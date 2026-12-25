// Derived from Nykysuomen sanalista v1, (c) Kotimaisten kielten tutkimuskeskus (Kotus) 2006.
// Licensed under the GNU LGPL: https://www.gnu.org/licenses/lgpl.html
// Changes: reduced to four-letter base forms, then split by hand into familiar and rare words.

/** Familiar words: puzzles, par and hints use only these. */
export const COMMON = `
  aamu aasi aate aave ahjo ahma ahne ahti aihe aika aina aine airo aisa aita aito aivo ajaa akka akku akne akti alas alku
  alla alle alue alus amme amok anoa ansa anti anto appi arka arki armo arpa arpi arvo asia aski aspi aste asua auki aula
  auma aura auto bugi data demo edes eheä ehjä ehkä ehto elin elää enin enne ensi enää ersä eräs este esto että eväs fani
  feta gnuu golf guru haju haka hake hako haku halu hame hana hara havu hera hete heti hifi hiha hiki hila hile hima himo
  hioa hius hoku home hovi huhu huit hula humu huvi hymy hyve hyvä häkä häly häpy hätä häät idea iglu ihan ihka ihme ihra
  iiri ilma ilme ilmi ilta ilve imeä info inho inka into ioni irti isku itiö itku itse itää jade jako jalo jana jano jazz
  jeni jojo joka joki joko joku jono jopa judo juju juku juna jury jyrä jyvä jämä jäte kade kaki kala kali kalu kama kamu
  kana kani kapi kare kari karu kasa kate kato katu keho kehu kehä keko kela keli kelo kera kerä kesy kesä keto kide kili
  kilo kilu kina kino kipu kiri kisa kisu kita kiva kivi kiwi kohu koje koju koko kola kolo kone koni kori koru kota koti
  koto kova kuha kuin kuja kuka kulu kumi kupu kura kuri kuru kuva kyky kyly kylä kynä käki käkö käpy käry käsi köli laho
  laji laki laku lama lana lapa lasi lata lati lato latu lava leka lelu lepo levy levä liha lika liki lila lima lime limu
  lino lisä logo lohi loka loki loma loru lovi lude luja luku lume lumi lumo lupa läjä läpi made maha main maja maku masu
  mato mehu mela melu meno menu meri mesi midi mies mikä mini minä mitä moka moni mopo moro moto muka muki muli muna muro
  muru musa must muta myös mäki mätä mökä napa naru nasu nata neli nenä neon nero nide niin nila nimi noin noja noki nolo
  nova nuha näin näky näkö nämä näpy närä oboe ohja ohje ohmi ohra ohut oire oiva okei okra oksa olio olka olki olla olmi
  olut omia onki onni oodi opas oppi opus oras orhi orja orpo orsi osin osio osto osua otsa otto otus outo ouzo paha paja
  paju pako pala palo pano papu para pari pata pato patu peli peni perä peso pesu pesä peti peto pian piha pihi piki pila
  pino pipo piru pito plus pois poju polo pomo poni pora pore poro pose povi pubi puhe pujo puku pula pulu puna pune punk
  pupu puro pusi pusu pyhä pyry päin pöly pöpi pöpö pösö pöty raha rahi raja raju rako rapa rapu rata ravi redi rehu reki
  rela resu riki rima ripa ripe risa risu rita rivi rivo rock roju romu roso rotu ruho ruis ruma runo rupi ruso räkä räsy
  sade saha saju sake saku sala sali salo sama sana sane sara sari sata sato satu savi savo savu sekä seos setä shop show
  side siis sija sika sima sini sinä siro siru sisu sitä sivu sola solu soma sopa sora sori sose sota sotu stop suka suku
  sula sulo sumo sumu suru susi suvi syke syli sysi syvä syys säde säie säkä särö sävy söpö taas tabu taco taho taju taka
  tali talo tapa taru tase taso taus tavu teho teko teku tela teos tere terä ties tila tili tina tipu tofu toga tori tosi
  tovi trio tuho tuki tuli tulo tupa tupo turo tuut tyly tyvi täky tämä täry täti tööt uhka uhma uhri uida uiva ujua ukki
  ukko ulos umpi uoma upea urea urho uros urut usea usko usva uuni uusi vaha vain vaja vaje vala vale valo valu vapa vara
  vari vasa vasu vati veke veli vene veri vero vesi veto vety viha viis vika vilu vino vipu vire viro visa visu voda vähä
  väki väkä väli väri vävy ydin yhtä yksi ylin ylle yllä yltä ylös yskä ähky äijä äiti ämmä äreä ässä ääni ääri öljy
`;

/** Rarer valid words: accepted as guesses, never used in puzzles or hints. */
export const EXTRA = `
  aapa aari aava afro afta agar ahaa ahde aimo aino ainu ajos alba alfa alho alin alli almu alpi alta alun ammu ampu anis
  apea apro arho asti auer auvo avec avio baba baby beat bodi brie budo byte chic city clou copy desi doku dödö dösä edam
  edus eeva ehei ehiö ehta ehyt eine eliö elje emiö emäs entä epuu erhe eriö essu etoa fiba folk foto gini gray haje hede
  hela hele helo hely hepo hevi hitu hiue homo huki hupa hupi huti hutu huut hynä häjy hämy hölö hönö höpö hötö idis iisi
  ilki impi iskä ismi iäti iätä jaha jaos jata jehu jive jodi jopi joro jota jumi juro just jyly jymy jyry jyty jytä jänö
  jörö kait kaje kajo kaks kale kara kasi kero khii kiho kihu kimo kiro koho komi kude kuje kuli kulo kumu kupo kure kusi
  kuta kuti kutu kuve kymi kyse kytö käly känä köhä lady lain lako lape lari ledi lemu lese lied liri liro liru liti lito
  litu live look lues luti lyly läsi löpö maar maho mali mana mani manu mari mars masi maya mesu miau miss misu mono mura
  mutu myky mäsä mäti möly naku nami namu nato nega nenu neva nisu nisä niva noro nupi nupo nupu nuti nysä näes näet näre
  nääs näät ohoh ohoi olas olvi ossi otin otos otso pahe peru phui phyi piip pimu pipi pisi pisu pivo poka pola poli poru
  puin puli puru pykä päre pöhö raki rasi rele remu repo reti rial riff rike ropo rove rujo ruko rymy rysy rysä ryti rytö
  räme rämä saos sees seis semi sial smog sopu soul suht suma supi suti swap säen säle säly sälä sälö sökö tagi tahi tain
  tanu taos tavi teak tele teli tenu tenä thai tihu tisu toka toki tola tomu tora toti toto trap tubi tuke tuku tuma tuta
  tykö typö tyrä tyyt tägi täpö tönö töpö törö udar uhku uija uksi umpu unho urpu ussa uuhi uuma uuno uute vaan vadi vaka
  vako vana vanu veks vesa vihi viri vita viti voro väre väsy ylen yliö ylkä ynnä yrjö zulu ähke äimä äkeä äksy älli ärjy
  äyri
`;
