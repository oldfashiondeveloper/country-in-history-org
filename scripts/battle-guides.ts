import type { Language } from '../src/languages.ts'
import articles from './battle-guides.json' with { type: 'json' }

interface Guide {
  title: string
  sections: string[][]
}

// Editorial additions are build-only. Never fall back to another language's prose.
export const guides: Record<string, Partial<Record<Language, Guide>>> = articles
export const references: Record<string, string[]> = {
  Q713516: [
    'https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/196769/america-hits-back-the-doolittle-tokyo-raiders/',
    'https://www.history.navy.mil/browse-by-topic/wars-conflicts-and-operations/world-war-ii/1942/halsey-doolittle-raid.html',
    'https://www.tcm.com/watchtcm/titles/451',
  ],
  Q131969: ['https://2500years.culture.gov.gr/en/chapters/i-machi-ton-thermopilon/chalkines-aichmes-velon'],
  Q302519: ['https://sahistory.org.za/article/remembering-battle-adwa'],
  Q38789: [
    'https://www.iwm.org.uk/sites/default/files/files/2023-10/second_world_war_galleries_large_print.pdf#page=51',
  ],
  Q1057910: ['https://www.mnd.gov.tw/File/28313#page=5'],
  Q277337: [
    'https://www.history.navy.mil/browse-by-topic/wars-conflicts-and-operations/korean-war/korea-operations/chosin-reservoir.html',
  ],
  Q153376: [
    'https://www.qattara.it/files/foto/download/it/732_IL-PARCO-STORICO-DEL-CAMPO-DI-BATTAGLIA-EL-ALAMEIN.pdf#page=7',
  ],
  Q747589: [
    'https://www.rottentomatoes.com/m/zulu_dawn/cast-and-crew',
    'https://www.nam.ac.uk/explore/zulu-war',
  ],
  Q173034: [
    'https://www.history.navy.mil/content/history/nhhc/browse-by-topic/wars-conflicts-and-operations/world-war-ii/1942/midway.html',
  ],
  Q179591: ['https://penelope.uchicago.edu/Thayer/e/roman/texts/polybius/3%2A.html'],
  Q179670: ['https://www.iranicaonline.org/articles/gaugamela-/'],
  Q203729: ['https://corum.ktb.gov.tr/EN-61494/kadesh-war-and-peace-treaty.html'],
  Q1273506: ['https://www.chiculture.org.hk/tc/china-five-thousand-years/3974'],
  Q605321: ['https://panipat.gov.in/the-first-battle-of-panipat-factors-for-ibrahims-defeat/'],
  Q1259218: ['https://panipat.gov.in/third-battle/'],
  Q1078359: ['https://zgjjjc.ccdi.gov.cn/bqml/bqxx/202509/t20250919_448620.html'],
  Q234188: ['https://sekigahara.pref.gifu.lg.jp/en/tour/ishida-mitsunari/'],
  Q33132: ['https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=pa002'],
  Q372153: ['https://www.81.mil.cn/js_208592/jdt_208593/10210150.html'],
  Q385180: [
    'https://www.cambridge.org/core/books/abs/making-of-the-modern-chinese-navy/qing-beiyang-fleets-defeat-in-the-battle-of-the-yellow-sea-1894/279D405465088B431E676720BBCAD5E3',
  ],
  Q130861: ['https://www.dhm.de/lemo/kapitel/der-zweite-weltkrieg/kriegsverlauf/schlacht-bei-kursk-1943'],
  Q130847: [
    'https://www.musee-armee.fr/fileadmin/user_upload/Documents/Communiques_Presse/MA_CP_L_hyperbataille_de_Verdun.pdf#page=2',
  ],
  Q154182: ['https://www.seelowerhoehen.de/'],
  Q1519185: ['https://history.army.mil/portals/143/Images/Publications/catalog/90-24.pdf#page=20'],
  Q714211: ['https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/wray.pdf#page=56'],
  Q604897: ['https://history.state.gov/milestones/1953-1960/dien-bien-phu'],
  Q296754: ['https://www.nam.ac.uk/explore/far-east-campaign'],
  Q217145: [
    'https://www.nationalww2museum.org/sites/default/files/2017-07/guadalcanal-fact-sheet.pdf#page=1',
  ],
  Q83224: [
    'https://www.english-heritage.org.uk/visit/places/1066-battle-of-hastings-abbey-and-battlefield/history-and-stories/what-happened-battle-hastings/',
  ],
  Q48314: ['https://collection.nam.ac.uk/detail.php?acc=1963-03-113-1'],
  Q16470: [
    'https://www.iwm.org.uk/sites/default/files/files/2023-10/second_world_war_galleries_large_print.pdf#page=97',
  ],
  Q171416: ['https://prints.rmg.co.uk/products/the-battle-of-trafalgar-21-october-1805-bhc0565'],
  Q1123353: ['https://www.nam.ac.uk/explore/zulu-war'],
  Q830059: ['https://zh.wikisource.org/wiki/三國志/卷54'],
  Q1195760: ['https://zh.wikisource.org/wiki/史記/卷073'],
  Q1291963: ['https://zh.wikisource.org/wiki/明史/卷1'],
  Q31900: ['https://www.worldhistory.org/marathon/'],
}

// Explicit historical connections across catalog wars and ambiguous names.
export const connections = [
  ['Q31900', 'Q131969', 'Q178850', 'Q204636'],
  ['Q201526', 'Q179670'],
  ['Q179591', 'Q200056'],
  ['Q1057910', 'Q830059'],
  ['Q605321', 'Q233414', 'Q1259218'],
  ['Q747589', 'Q1123353'],
  ['Q385180', 'Q2273445'],
  ['Q1377639', 'Q33132', 'Q841268', 'Q905574'],
  ['Q130847', 'Q132568', 'Q5454155'],
  ['Q52418', 'Q713516', 'Q488'],
  ['Q713516', 'Q207165', 'Q173034', 'Q217145'],
  ['Q217145', 'Q696438'],
  ['Q162250', 'Q153376'],
  ['Q714211', 'Q151290'],
  ['Q38789', 'Q130861', 'Q154182'],
  ['Q16470', 'Q16471'],
  ['Q171416', 'Q134114', 'Q48314'],
  ['Q83224', 'Q1519185'],
]
