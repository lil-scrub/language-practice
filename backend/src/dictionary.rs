//! CC-CEDICT, bundled into the binary. Lookups are by simplified or traditional characters.

use std::{collections::HashMap, io::Read};

use serde::Serialize;

static CEDICT: &[u8] = include_bytes!("../data/cedict.txt.gz");

pub struct Dictionary {
    /// (simplified, traditional, rest of the line), sorted by simplified.
    lines: Vec<(&'static str, &'static str, &'static str)>,
    /// Traditional to simplified.
    traditional: HashMap<&'static str, &'static str>,
}

/// The longest word to look for in running text, in characters.
const LONGEST: usize = 8;

/// One pronunciation of a word.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Entry {
    pub pinyin: String,
    /// The first meaning.
    pub english: String,
    pub meanings: Vec<String>,
}

impl Dictionary {
    pub fn load() -> anyhow::Result<Self> {
        let mut text = String::new();
        flate2::read::GzDecoder::new(CEDICT).read_to_string(&mut text)?;
        // Kept for the life of the server, so the index can borrow from it.
        let text: &'static str = text.leak();
        let mut lines: Vec<_> = text
            .lines()
            .filter(|line| !line.starts_with('#'))
            .filter_map(|line| {
                let (traditional, rest) = line.split_once(' ')?;
                let (simplified, rest) = rest.split_once(' ')?;
                Some((simplified, traditional, rest))
            })
            .collect();
        anyhow::ensure!(!lines.is_empty(), "the dictionary is empty");
        lines.sort_by_key(|line| line.0);
        let mut traditional = HashMap::with_capacity(lines.len());
        for line in &lines {
            traditional.entry(line.1).or_insert(line.0);
        }
        Ok(Self { lines, traditional })
    }

    /// The simplified form of a word typed in either script.
    pub fn simplified<'a>(&self, word: &'a str) -> &'a str {
        if !self.matches(word).is_empty() {
            return word;
        }
        self.traditional.get(word).copied().unwrap_or(word)
    }

    /// The dictionary words in running text, in simplified characters, each listed once.
    /// Takes the longest word at each point, so it can occasionally split a sentence wrongly.
    pub fn words_in(&self, text: &str) -> Vec<String> {
        let chars: Vec<char> = text.chars().collect();
        let mut words: Vec<String> = Vec::new();
        let mut at = 0;
        while at < chars.len() {
            let found = (1..=LONGEST.min(chars.len() - at)).rev().find_map(|len| {
                let candidate: String = chars[at..at + len].iter().collect();
                if !is_hanzi(&candidate) {
                    return None;
                }
                let word = self.simplified(&candidate);
                (!self.matches(word).is_empty()).then(|| (len, word.to_owned()))
            });
            let Some((len, word)) = found else {
                at += 1;
                continue;
            };
            if !words.contains(&word) {
                words.push(word);
            }
            at += len;
        }
        words
    }

    fn matches(&self, simplified: &str) -> &[(&'static str, &'static str, &'static str)] {
        let start = self.lines.partition_point(|line| line.0 < simplified);
        let end = self.lines.partition_point(|line| line.0 <= simplified);
        &self.lines[start..end]
    }

    /// Every pronunciation, with surnames and cross-references after ordinary words.
    pub fn lookup(&self, simplified: &str) -> Vec<Entry> {
        let mut entries: Vec<(bool, Entry)> = Vec::new();
        for (_, _, rest) in self.matches(simplified) {
            let Some((pinyin, glosses)) =
                rest.strip_prefix('[').and_then(|rest| rest.split_once(']'))
            else {
                continue;
            };
            let raw: Vec<&str> = glosses
                .split('/')
                .map(str::trim)
                .filter(|g| !g.is_empty() && !g.starts_with("CL:"))
                .collect();
            let minor = pinyin.starts_with(|c: char| c.is_ascii_uppercase())
                || raw.first().is_none_or(|g| is_reference(g));
            let mut meanings: Vec<String> = raw
                .iter()
                .filter(|g| !is_reference(g))
                .map(|g| without_notes(g))
                .filter(|g| !g.is_empty())
                .collect();
            if meanings.is_empty() {
                meanings = raw.iter().map(|g| g.to_string()).collect();
            }
            let Some(english) = meanings.first().cloned() else {
                continue;
            };
            let pinyin = tone_marks(pinyin);
            match entries.iter_mut().find(|(_, e)| e.pinyin == pinyin) {
                Some((_, _)) if minor => {}
                Some((was_minor, entry)) if *was_minor => {
                    *was_minor = false;
                    entry.english = english;
                    entry.meanings = meanings;
                }
                Some((_, entry)) => entry.meanings.extend(meanings),
                None => entries.push((
                    minor,
                    Entry {
                        pinyin,
                        english,
                        meanings,
                    },
                )),
            }
        }
        entries.sort_by_key(|(minor, _)| *minor);
        entries.into_iter().map(|(_, entry)| entry).collect()
    }
}

pub fn is_hanzi(text: &str) -> bool {
    let valid = |c| matches!(c, '\u{3007}' | '\u{3400}'..='\u{9fff}' | '\u{20000}'..='\u{323af}');
    !text.is_empty() && text.chars().count() <= 20 && text.chars().all(valid)
}

fn is_reference(gloss: &str) -> bool {
    [
        "variant of",
        "old variant of",
        "surname ",
        "used in ",
        "see ",
        "Taiwan pr.",
        "also pr.",
    ]
    .iter()
    .any(|prefix| gloss.starts_with(prefix))
}

/// Drops anything in parentheses, such as usage notes and measure words.
fn without_notes(gloss: &str) -> String {
    let mut depth = 0;
    let mut kept = String::new();
    for c in gloss.chars() {
        match c {
            '(' => depth += 1,
            ')' => depth = (depth - 1).max(0),
            _ if depth == 0 => kept.push(c),
            _ => {}
        }
    }
    kept.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// "ni3 hao3" → "nǐ hǎo"
fn tone_marks(numbered: &str) -> String {
    numbered
        .split(' ')
        .map(mark_syllable)
        .collect::<Vec<_>>()
        .join(" ")
}

fn mark_syllable(syllable: &str) -> String {
    let syllable = syllable.replace("u:", "ü").replace("U:", "Ü");
    let Some(tone) = syllable.chars().last().and_then(|c| c.to_digit(10)) else {
        return syllable;
    };
    let letters: Vec<char> = syllable[..syllable.len() - 1].chars().collect();
    let find = |wanted: &str| letters.iter().position(|c| wanted.contains(*c));
    // The mark goes on a or e, then the o of ou, then the last vowel.
    let marked = find("aeAE")
        .or_else(|| {
            letters
                .windows(2)
                .position(|w| matches!(w, ['o' | 'O', 'u']))
        })
        .or_else(|| letters.iter().rposition(|c| "iouüOÜ".contains(*c)));
    letters
        .iter()
        .enumerate()
        .map(|(i, c)| {
            if Some(i) == marked {
                with_tone(*c, tone)
            } else {
                *c
            }
        })
        .collect()
}

fn with_tone(vowel: char, tone: u32) -> char {
    [
        "aāáǎà",
        "eēéěè",
        "iīíǐì",
        "oōóǒò",
        "uūúǔù",
        "üǖǘǚǜ",
        "AĀÁǍÀ",
        "EĒÉĚÈ",
        "OŌÓǑÒ",
        "ÜǕǗǙǛ",
    ]
    .iter()
    .find(|row| row.starts_with(vowel))
    .and_then(|row| row.chars().nth(tone as usize))
    .unwrap_or(vowel)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn marks_tones() {
        for (numbered, marked) in [
            ("ni3 hao3", "nǐ hǎo"),
            ("nu:3 er2", "nǚ ér"),
            ("Zhong1 guo2", "Zhōng guó"),
            ("peng2 you5", "péng you"),
            ("shui3 gou3 gui4 liu2", "shuǐ gǒu guì liú"),
            ("xue2 sheng5", "xué sheng"),
        ] {
            assert_eq!(tone_marks(numbered), marked);
        }
    }

    #[test]
    fn looks_up_words() {
        let dictionary = Dictionary::load().unwrap();
        let first = |word| dictionary.lookup(word).remove(0);
        // The everyday word comes before the surname.
        assert_eq!(first("水").english, "water");
        assert_eq!(first("水").pinyin, "shuǐ");
        // Notes and measure words are left out.
        assert_eq!(first("人").english, "person; people");
        assert_eq!(first("朋友").meanings, ["friend"]);
        assert_eq!(first("是").english, "to be");
        assert!(dictionary.lookup("行").len() >= 3);
        assert_eq!(dictionary.simplified("謝謝"), "谢谢");
        assert!(dictionary.lookup("不是词吧").is_empty());
    }

    #[test]
    fn finds_words_in_notes() {
        let dictionary = Dictionary::load().unwrap();
        assert_eq!(
            dictionary.words_in("Likes 爬山 (hiking), 他喜歡游泳。爬山!"),
            ["爬山", "他", "喜欢", "游泳"]
        );
        assert!(dictionary.words_in("no Chinese, ok？").is_empty());
    }
}
