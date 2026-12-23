export type Question = { hanzi: string; pinyin: string; english: string }
export type Topic = { id: string; title: string; question: Question; followUps: Question[] }

const q = (hanzi: string, pinyin: string, english: string): Question => ({ hanzi, pinyin, english })

/** Notes are saved under each topic's id, so don't change an id once it's in use. */
export const TOPICS: Topic[] = [
  {
    id: 'hometown',
    title: 'Hometown',
    question: q('你是哪里人？', 'Nǐ shì nǎlǐ rén?', 'Where are you from?'),
    followUps: [
      q('你现在住在哪里？', 'Nǐ xiànzài zhù zài nǎlǐ?', 'Where do you live now?'),
      q('你在那里住了多久了？', 'Nǐ zài nàlǐ zhùle duō jiǔ le?', 'How long have you lived there?'),
      q('你的家乡有什么好玩的地方？', 'Nǐ de jiāxiāng yǒu shénme hǎowán de dìfang?', 'What fun places are there in your hometown?'),
      q('你最喜欢那里的什么？', 'Nǐ zuì xǐhuan nàlǐ de shénme?', 'What do you like most about it?'),
    ],
  },
  {
    id: 'hobbies',
    title: 'Hobbies',
    question: q('你有什么爱好？', 'Nǐ yǒu shénme àihào?', 'What hobbies do you have?'),
    followUps: [
      q('你是什么时候开始的？', 'Nǐ shì shénme shíhou kāishǐ de?', 'When did you start?'),
      q('你为什么喜欢它？', 'Nǐ wèishénme xǐhuan tā?', 'Why do you like it?'),
      q('你多久做一次？', 'Nǐ duō jiǔ zuò yí cì?', 'How often do you do it?'),
      q('你想学什么新的爱好？', 'Nǐ xiǎng xué shénme xīn de àihào?', 'What new hobby would you like to learn?'),
    ],
  },
  {
    id: 'work',
    title: 'Work',
    question: q('你做什么工作？', 'Nǐ zuò shénme gōngzuò?', 'What do you do for work?'),
    followUps: [
      q('你做这个工作多久了？', 'Nǐ zuò zhège gōngzuò duō jiǔ le?', 'How long have you done this job?'),
      q('你喜欢你的工作吗？为什么？', 'Nǐ xǐhuan nǐ de gōngzuò ma? Wèishénme?', 'Do you like your job? Why?'),
      q('你的工作忙不忙？', 'Nǐ de gōngzuò máng bu máng?', 'Is your job busy?'),
      q('你小时候想做什么工作？', 'Nǐ xiǎoshíhou xiǎng zuò shénme gōngzuò?', 'What job did you want when you were little?'),
    ],
  },
  {
    id: 'festivals',
    title: 'Festivals',
    question: q('你们那里有什么节日？', 'Nǐmen nàlǐ yǒu shénme jiérì?', 'What are some festivals around you?'),
    followUps: [
      q('你最喜欢哪个节日？', 'Nǐ zuì xǐhuan nǎge jiérì?', 'Which festival is your favorite?'),
      q('你们怎么庆祝？', 'Nǐmen zěnme qìngzhù?', 'How do you celebrate?'),
      q('过节的时候你们吃什么？', 'Guòjié de shíhou nǐmen chī shénme?', 'What do you eat during the festival?'),
      q('你跟谁一起过节？', 'Nǐ gēn shéi yìqǐ guòjié?', 'Who do you celebrate with?'),
    ],
  },
  {
    id: 'food',
    title: 'Food',
    question: q('你喜欢吃什么？', 'Nǐ xǐhuan chī shénme?', 'What do you like to eat?'),
    followUps: [
      q('你们那里有什么特色菜？', 'Nǐmen nàlǐ yǒu shénme tèsè cài?', 'What are the local specialties where you are?'),
      q('你会做饭吗？', 'Nǐ huì zuòfàn ma?', 'Can you cook?'),
      q('你最拿手的菜是什么？', 'Nǐ zuì náshǒu de cài shì shénme?', 'What dish do you make best?'),
      q('有什么东西你不喜欢吃？', 'Yǒu shénme dōngxi nǐ bù xǐhuan chī?', 'Is there anything you don’t like to eat?'),
    ],
  },
  {
    id: 'languages',
    title: 'Learning languages',
    question: q('你为什么学英语？', 'Nǐ wèishénme xué Yīngyǔ?', 'Why are you learning English?'),
    followUps: [
      q('你学了多久了？', 'Nǐ xuéle duō jiǔ le?', 'How long have you been learning?'),
      q('你觉得什么最难？', 'Nǐ juéde shénme zuì nán?', 'What do you find hardest?'),
      q('你平时怎么练习？', 'Nǐ píngshí zěnme liànxí?', 'How do you usually practice?'),
      q('你还会说什么语言？', 'Nǐ hái huì shuō shénme yǔyán?', 'What other languages do you speak?'),
    ],
  },
  {
    id: 'weekend',
    title: 'Weekends',
    question: q('你周末喜欢做什么？', 'Nǐ zhōumò xǐhuan zuò shénme?', 'What do you like to do on weekends?'),
    followUps: [
      q('你上个周末做了什么？', 'Nǐ shàng ge zhōumò zuòle shénme?', 'What did you do last weekend?'),
      q('这个周末你有什么打算？', 'Zhège zhōumò nǐ yǒu shénme dǎsuàn?', 'What are your plans this weekend?'),
      q('你喜欢出去玩还是在家休息？', 'Nǐ xǐhuan chūqù wán háishi zài jiā xiūxi?', 'Do you prefer going out or resting at home?'),
      q('你周末几点起床？', 'Nǐ zhōumò jǐ diǎn qǐchuáng?', 'What time do you get up on weekends?'),
    ],
  },
  {
    id: 'travel',
    title: 'Travel',
    question: q('你喜欢旅游吗？', 'Nǐ xǐhuan lǚyóu ma?', 'Do you like to travel?'),
    followUps: [
      q('你去过哪些地方？', 'Nǐ qùguo nǎxiē dìfang?', 'What places have you been to?'),
      q('你最喜欢哪个地方？为什么？', 'Nǐ zuì xǐhuan nǎge dìfang? Wèishénme?', 'Which place is your favorite? Why?'),
      q('你下次想去哪里？', 'Nǐ xià cì xiǎng qù nǎlǐ?', 'Where do you want to go next?'),
      q('你喜欢一个人旅游还是跟朋友一起去？', 'Nǐ xǐhuan yí ge rén lǚyóu háishi gēn péngyou yìqǐ qù?', 'Do you prefer traveling alone or with friends?'),
    ],
  },
  {
    id: 'entertainment',
    title: 'Music, movies and TV',
    question: q('你最近在看什么电影或者电视剧？', 'Nǐ zuìjìn zài kàn shénme diànyǐng huòzhě diànshìjù?', 'What movies or shows have you been watching lately?'),
    followUps: [
      q('是关于什么的？', 'Shì guānyú shénme de?', 'What is it about?'),
      q('你喜欢听什么音乐？', 'Nǐ xǐhuan tīng shénme yīnyuè?', 'What music do you like?'),
      q('你最喜欢的歌手是谁？', 'Nǐ zuì xǐhuan de gēshǒu shì shéi?', 'Who is your favorite singer?'),
      q('你可以给我推荐一部中国电影吗？', 'Nǐ kěyǐ gěi wǒ tuījiàn yí bù Zhōngguó diànyǐng ma?', 'Can you recommend me a Chinese movie?'),
    ],
  },
]

/** For when you get stuck mid-conversation. */
export const PHRASES: Question[] = [
  q('请再说一遍。', 'Qǐng zài shuō yí biàn.', 'Please say that again.'),
  q('请说慢一点。', 'Qǐng shuō màn yìdiǎn.', 'Please speak a bit slower.'),
  q('这是什么意思？', 'Zhè shì shénme yìsi?', 'What does this mean?'),
  q('这个用中文怎么说？', 'Zhège yòng Zhōngwén zěnme shuō?', 'How do you say this in Chinese?'),
  q('你可以打字给我看吗？', 'Nǐ kěyǐ dǎzì gěi wǒ kàn ma?', 'Can you type it out for me?'),
  q('你呢？', 'Nǐ ne?', 'How about you?'),
]
