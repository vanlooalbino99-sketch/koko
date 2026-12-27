// Génère app/modules/bs-carte-villes.js : noms des pays et grandes villes du monde, en français et en anglais, pour la
// « Carte clients », « Visiteurs en direct » et la recherche d'un lieu (bs-globe).
// Outil ponctuel, hors build. Dépendance à installer temporairement, dans un autre dossier :
//   npm i --no-save --prefix <dossier> all-the-cities@3
//   node scripts/gen-carte-villes.mjs <dossier>
// Villes : GeoNames via all-the-cities (CC BY 4.0). Capitales ; huit premières villes de chaque pays (100 000 habitants au
// moins) ; villes de plus de 750 000 habitants, européennes de plus de 250 000, françaises de plus de 45 000.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const cities = createRequire(resolve(process.argv[2] || '.', 'index.js'))('all-the-cities');

// Pays du fond de carte (Natural Earth, noms anglais abrégés) → nom français. '' : pas de nom sur la carte.
const PAYS = {
  'Fiji': 'Fidji', 'Tanzania': 'Tanzanie', 'W. Sahara': 'Sahara occidental', 'Canada': 'Canada', 'United States of America': 'États-Unis',
  'Kazakhstan': 'Kazakhstan', 'Uzbekistan': 'Ouzbékistan', 'Papua New Guinea': 'Papouasie-N.-G.', 'Indonesia': 'Indonésie',
  'Argentina': 'Argentine', 'Chile': 'Chili', 'Dem. Rep. Congo': 'RD Congo', 'Somalia': 'Somalie', 'Kenya': 'Kenya', 'Sudan': 'Soudan',
  'Chad': 'Tchad', 'Haiti': 'Haïti', 'Dominican Rep.': 'Rép. dominicaine', 'Russia': 'Russie', 'Bahamas': 'Bahamas',
  'Falkland Is.': 'Malouines', 'Norway': 'Norvège', 'Greenland': 'Groenland', 'Fr. S. Antarctic Lands': 'Terres australes fr.',
  'Timor-Leste': 'Timor oriental', 'South Africa': 'Afrique du Sud', 'Lesotho': 'Lesotho', 'Mexico': 'Mexique', 'Uruguay': 'Uruguay',
  'Brazil': 'Brésil', 'Bolivia': 'Bolivie', 'Peru': 'Pérou', 'Colombia': 'Colombie', 'Panama': 'Panama', 'Costa Rica': 'Costa Rica',
  'Nicaragua': 'Nicaragua', 'Honduras': 'Honduras', 'El Salvador': 'Salvador', 'Guatemala': 'Guatemala', 'Belize': 'Belize',
  'Venezuela': 'Venezuela', 'Guyana': 'Guyana', 'Suriname': 'Suriname', 'France': 'France', 'Ecuador': 'Équateur',
  'Puerto Rico': 'Porto Rico', 'Jamaica': 'Jamaïque', 'Cuba': 'Cuba', 'Zimbabwe': 'Zimbabwe', 'Botswana': 'Botswana',
  'Namibia': 'Namibie', 'Senegal': 'Sénégal', 'Mali': 'Mali', 'Mauritania': 'Mauritanie', 'Benin': 'Bénin', 'Niger': 'Niger',
  'Nigeria': 'Nigeria', 'Cameroon': 'Cameroun', 'Togo': 'Togo', 'Ghana': 'Ghana', "Côte d'Ivoire": "Côte d'Ivoire", 'Guinea': 'Guinée',
  'Guinea-Bissau': 'Guinée-Bissau', 'Liberia': 'Liberia', 'Sierra Leone': 'Sierra Leone', 'Burkina Faso': 'Burkina Faso',
  'Central African Rep.': 'Centrafrique', 'Congo': 'Congo', 'Gabon': 'Gabon', 'Eq. Guinea': 'Guinée équatoriale', 'Zambia': 'Zambie',
  'Malawi': 'Malawi', 'Mozambique': 'Mozambique', 'eSwatini': 'Eswatini', 'Angola': 'Angola', 'Burundi': 'Burundi', 'Israel': 'Israël',
  'Lebanon': 'Liban', 'Madagascar': 'Madagascar', 'Palestine': 'Palestine', 'Gambia': 'Gambie', 'Tunisia': 'Tunisie',
  'Algeria': 'Algérie', 'Jordan': 'Jordanie', 'United Arab Emirates': 'Émirats arabes unis', 'Qatar': 'Qatar', 'Kuwait': 'Koweït',
  'Iraq': 'Irak', 'Oman': 'Oman', 'Vanuatu': 'Vanuatu', 'Cambodia': 'Cambodge', 'Thailand': 'Thaïlande', 'Laos': 'Laos',
  'Myanmar': 'Birmanie', 'Vietnam': 'Viêt Nam', 'North Korea': 'Corée du Nord', 'South Korea': 'Corée du Sud', 'Mongolia': 'Mongolie',
  'India': 'Inde', 'Bangladesh': 'Bangladesh', 'Bhutan': 'Bhoutan', 'Nepal': 'Népal', 'Pakistan': 'Pakistan',
  'Afghanistan': 'Afghanistan', 'Tajikistan': 'Tadjikistan', 'Kyrgyzstan': 'Kirghizistan', 'Turkmenistan': 'Turkménistan',
  'Iran': 'Iran', 'Syria': 'Syrie', 'Armenia': 'Arménie', 'Sweden': 'Suède', 'Belarus': 'Biélorussie', 'Ukraine': 'Ukraine',
  'Poland': 'Pologne', 'Austria': 'Autriche', 'Hungary': 'Hongrie', 'Moldova': 'Moldavie', 'Romania': 'Roumanie',
  'Lithuania': 'Lituanie', 'Latvia': 'Lettonie', 'Estonia': 'Estonie', 'Germany': 'Allemagne', 'Bulgaria': 'Bulgarie',
  'Greece': 'Grèce', 'Turkey': 'Turquie', 'Albania': 'Albanie', 'Croatia': 'Croatie', 'Switzerland': 'Suisse',
  'Luxembourg': 'Luxembourg', 'Belgium': 'Belgique', 'Netherlands': 'Pays-Bas', 'Portugal': 'Portugal', 'Spain': 'Espagne',
  'Ireland': 'Irlande', 'New Caledonia': 'Nouvelle-Calédonie', 'Solomon Is.': 'Îles Salomon', 'New Zealand': 'Nouvelle-Zélande',
  'Australia': 'Australie', 'Sri Lanka': 'Sri Lanka', 'China': 'Chine', 'Taiwan': 'Taïwan', 'Italy': 'Italie', 'Denmark': 'Danemark',
  'United Kingdom': 'Royaume-Uni', 'Iceland': 'Islande', 'Azerbaijan': 'Azerbaïdjan', 'Georgia': 'Géorgie',
  'Philippines': 'Philippines', 'Malaysia': 'Malaisie', 'Brunei': 'Brunei', 'Slovenia': 'Slovénie', 'Finland': 'Finlande',
  'Slovakia': 'Slovaquie', 'Czechia': 'Tchéquie', 'Eritrea': 'Érythrée', 'Japan': 'Japon', 'Paraguay': 'Paraguay', 'Yemen': 'Yémen',
  'Saudi Arabia': 'Arabie saoudite', 'Antarctica': 'Antarctique', 'N. Cyprus': '', 'Cyprus': 'Chypre', 'Morocco': 'Maroc',
  'Egypt': 'Égypte', 'Libya': 'Libye', 'Ethiopia': 'Éthiopie', 'Djibouti': 'Djibouti', 'Somaliland': '', 'Uganda': 'Ouganda',
  'Rwanda': 'Rwanda', 'Bosnia and Herz.': 'Bosnie-Herzégovine', 'Macedonia': 'Macédoine du Nord', 'Serbia': 'Serbie', 'Montenegro': 'Monténégro',
  'Kosovo': 'Kosovo', 'Trinidad and Tobago': 'Trinité-et-Tobago', 'S. Sudan': 'Soudan du Sud', 'Jersey': 'Jersey', 'Guernsey': 'Guernesey',
  'Isle of Man': 'Île de Man', 'Malta': 'Malte', 'Liechtenstein': 'Liechtenstein', 'Åland': 'Åland', 'Faeroe Is.': 'Îles Féroé', 'Andorra': 'Andorre',
  'Vatican': '', 'Micronesia': 'Micronésie', 'Marshall Is.': 'Îles Marshall', 'N. Mariana Is.': 'Îles Mariannes', 'U.S. Virgin Is.': 'Îles Vierges am.',
  'Guam': 'Guam', 'American Samoa': 'Samoa américaines', 'S. Geo. and the Is.': 'Géorgie du Sud', 'Br. Indian Ocean Ter.': '', 'Saint Helena': 'Sainte-Hélène',
  'Pitcairn Is.': 'Pitcairn', 'Anguilla': 'Anguilla', 'Cayman Is.': 'Îles Caïmans', 'Bermuda': 'Bermudes', 'British Virgin Is.': 'Îles Vierges brit.',
  'Turks and Caicos Is.': 'Îles Turques-et-Caïques', 'Montserrat': 'Montserrat', 'Tonga': 'Tonga', 'Singapore': 'Singapour', 'Seychelles': 'Seychelles',
  'São Tomé and Principe': 'São Tomé-et-Príncipe', 'San Marino': 'Saint-Marin', 'Samoa': 'Samoa', 'St. Vin. and Gren.': 'Saint-Vincent', 'Saint Lucia': 'Sainte-Lucie',
  'St. Kitts and Nevis': 'Saint-Kitts-et-Nevis', 'Palau': 'Palaos', 'Niue': 'Niue', 'Cook Is.': 'Îles Cook', 'Aruba': 'Aruba', 'Curaçao': 'Curaçao', 'Nauru': 'Nauru',
  'Monaco': 'Monaco', 'Mauritius': 'Maurice', 'Maldives': 'Maldives', 'Kiribati': 'Kiribati', 'Grenada': 'Grenade', 'St. Pierre and Miquelon': 'Saint-Pierre-et-Miquelon',
  'Wallis and Futuna Is.': 'Wallis-et-Futuna', 'St-Martin': 'Saint-Martin', 'St-Barthélemy': 'Saint-Barthélemy', 'Fr. Polynesia': 'Polynésie française', 'Dominica': 'Dominique',
  'Comoros': 'Comores', 'Macao': 'Macao', 'Hong Kong': '', 'Cabo Verde': 'Cap-Vert', 'Barbados': 'Barbade', 'Bahrain': 'Bahreïn', 'Indian Ocean Ter.': '',
  'Heard I. and McDonald Is.': '', 'Norfolk Island': 'Norfolk', 'Ashmore and Cartier Is.': '', 'Antigua and Barb.': 'Antigua-et-Barbuda', 'Siachen Glacier': '', 'Sint Maarten': '',
};
// Nom anglais, quand Natural Earth l'abrège ou l'écrit autrement.
const ANGLAIS = {
  'W. Sahara': 'Western Sahara', 'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'Falkland Is.': 'Falkland Islands',
  'Fr. S. Antarctic Lands': 'French Southern Lands', 'Eq. Guinea': 'Equatorial Guinea', 'eSwatini': 'Eswatini', 'Solomon Is.': 'Solomon Islands',
  'Bosnia and Herz.': 'Bosnia & Herzegovina', 'Macedonia': 'North Macedonia', 'S. Sudan': 'South Sudan', 'Trinidad and Tobago': 'Trinidad & Tobago',
  'Faeroe Is.': 'Faroe Islands', 'Åland': 'Åland', 'Marshall Is.': 'Marshall Islands', 'N. Mariana Is.': 'N. Mariana Islands', 'U.S. Virgin Is.': 'US Virgin Islands',
  'S. Geo. and the Is.': 'South Georgia', 'Pitcairn Is.': 'Pitcairn', 'Cayman Is.': 'Cayman Islands', 'British Virgin Is.': 'British Virgin Islands',
  'Turks and Caicos Is.': 'Turks & Caicos', 'São Tomé and Principe': 'São Tomé & Príncipe', 'St. Vin. and Gren.': 'St. Vincent', 'Saint Lucia': 'St. Lucia',
  'St. Kitts and Nevis': 'St. Kitts & Nevis', 'Cook Is.': 'Cook Islands', 'St. Pierre and Miquelon': 'St. Pierre & Miquelon', 'Wallis and Futuna Is.': 'Wallis & Futuna',
  'St-Martin': 'St. Martin', 'St-Barthélemy': 'St. Barts', 'Fr. Polynesia': 'French Polynesia', 'Cabo Verde': 'Cape Verde', 'Antigua and Barb.': 'Antigua & Barbuda',
};
// Quartiers, arrondissements et doublons que GeoNames range parmi les villes.
const SANS = new Set(('AE:Musaffah|AT:Favoriten|AT:Donaustadt|AT:Floridsdorf|BD:Shibganj|BD:Natore|BD:Tungi|BD:Narsingdi|BR:Guarulhos|BR:Nova Iguaçu|BR:Duque de Caxias|CA:Mississauga|CA:North York|CA:Scarborough|CD:Masina|CF:Bimbo|CI:Abobo|' +
  'CL:Puente Alto|CL:San Bernardo|CN:Dadonghai|CN:Guankou|CN:Tongshan|CN:Zhabei|CN:Shangyu|CU:Diez de Octubre|CU:Arroyo Naranjo|DE:Wandsbek|DE:Bochum-Hordel|DE:Marienthal|DE:Hamburg-Nord|DE:Eimsbüttel|DE:Altona|' +
  'DO:Santo Domingo Oeste|DO:Santo Domingo Este|DO:Bella Vista|EC:Eloy Alfaro|ES:Eixample|ES:L\'Hospitalet de Llobregat|ES:Latina|ES:Carabanchel|GB:Brent|GB:Islington|GH:Atsiaman|GH:Takoradi|GH:Teshi Old Town|GN:Camayenne|' +
  'GR:Piraeus|GR:Peristéri|GR:Kallithéa|GT:Mixco|GT:Villa Nueva|GT:Petapa|GT:San Juan Sacatepéquez|GT:Villa Canales|HK:Kowloon|HK:Tsuen Wan|HK:Yuen Long Kau Hui|HT:Carrefour|HT:Delmas 73|HT:Pétionville|HT:Croix-des-Bouquets|HT:Tigwav|' +
  'HU:Budapest XI. kerület|HU:Zugló|ID:Bekasi|ID:Tangerang|ID:South Tangerang|ID:Depok|IL:West Jerusalem|IL:Rishon LeẔiyyon|IL:Petaẖ Tiqwa|IL:H̱olon|IL:Bnei Brak|IN:Navi Mumbai|IN:Najafgarh|IN:Pimpri|IN:Kalyān|IN:Thāne|IN:Nowrangapur|IN:Faridabad|' +
  'IN:Ghāziābād|IN:Dombivli|IN:Teni|IN:Hāora|IN:Shivaji Nagar|IN:Rohini|IN:Narela|IN:Delhi|IQ:Al Mawşil al Jadīdah|IQ:Al Başrah al Qadīmah|IQ:Abū Ghurayb|IR:Karaj|IR:Pasragad Branch|IR:Kahrīz|JM:New Kingston|JM:Portmore|JO:Russeifa|' +
  'JO:Wādī as Sīr|JO:‘Ajlūn|JP:Yono|JP:Kawasaki|JP:Sakai|KH:Takeo|KP:Hŭngnam|KR:Goyang-si|KR:Seongnam-si|KR:Bucheon-si|KW:Al Aḩmadī|KW:Ḩawallī|KW:As Sālimīyah|KW:Şabāḩ as Sālim|LB:Ra’s Bayrūt|LK:Dehiwala-Mount Lavinia|LK:Moratuwa|' +
  'LK:Pita Kotte|LK:Sri Jayewardenepura Kotte|LY:Zawiya|MA:Sale|MU:Beau Bassin-Rose Hill|MU:Vacoas|MX:Iztapalapa|MX:Ecatepec de Morelos|MX:Gustavo Adolfo Madero|MX:Zapopan|MX:Ciudad Nezahualcoyotl|MX:Naucalpan de Juárez|MY:Klang|' +
  'MY:Kampung Baru Subang|MY:Subang Jaya|MY:Petaling Jaya|MY:Shah Alam|MZ:Matola|NZ:Manukau City|NZ:North Shore|OM:Seeb|OM:Bawshar|OM:As Suwayq|PA:San Miguelito|PA:Juan Díaz|PE:Callao|PH:Quezon City|PH:Caloocan City|PH:Budta|PH:Malingao|PH:Taguig|PH:Pasig City|PH:Las Piñas|PH:Antipolo|PR:Bayamón|PR:Carolina|' +
  'PS:East Jerusalem|PS:Jabālyā|PT:Amadora|PT:Queluz|PY:San Lorenzo|PY:Capiatá|PY:Lambaré|PY:Fernando de la Mora|QA:Ar Rayyān|RO:Sector 2|RO:Sector 3|RO:Sector 4|RO:Sector 5|RO:Sector 6|RS:Zemun|SA:Sulţānah|SE:Sollentuna|SE:Södermalm|' +
  'SG:Woodlands|SN:Pikine|SN:Thiès Nones|SN:Tiébo|SS:Winejok|SV:Soyapango|SV:Mejicanos|SV:Santa Tecla|SV:Apopa|SY:Al Bāb|TH:Samut Prakan|TH:Mueang Nonthaburi|TH:Pak Kret|TR:Çankaya|TW:Banqiao|US:Brooklyn|US:Queens|US:Manhattan|US:The Bronx|' +
  'US:Fort Worth|ZA:Soweto|ZA:Benoni|ZA:Tembisa|ZW:Chitungwiza|ZW:Epworth|FR:Cergy-Pontoise|FR:Saint-Quentin-en-Yvelines|DZ:Boumerdas|BI:Gitega|XK:Mitrovicë|MM:Bago').split('|'));
// Nom de GeoNames → [français, anglais] ; '=' : le nom de GeoNames. « PAYS:nom » quand deux villes portent le même.
const NOMS = {
  'Abu Dhabi': ['Abou Dabi'], 'Ajman City': ['Ajman', 'Ajman'], 'Ras Al Khaimah City': ['Ras el Khaïmah', 'Ras Al Khaimah'], Dubai: ['Dubaï'], Sharjah: ['Charjah'],
  Kabul: ['Kaboul'], 'Kandahār': ['Kandahar', 'Kandahar'], 'Mazār-e Sharīf': ['Mazar-e-Charif', 'Mazar-i-Sharif'], 'Herāt': ['Hérat', 'Herat'], 'Jalālābād': ['Jalalabad', 'Jalalabad'], Kunduz: ['Kondoz'],
  Yerevan: ['Erevan'], 'N’dalatando': ["N'dalatando", "N'dalatando"], Vienna: ['Vienne'], Salzburg: ['Salzbourg'], Baku: ['Bakou'], Ganja: ['Gandja'], 'Sumqayıt': ['Soumgaït', 'Sumgait'],
  Dhaka: ['Dacca'], 'Rājshāhi': ['Rajshahi', 'Rajshahi'], Brussels: ['Bruxelles'], Antwerpen: ['Anvers', 'Antwerp'], Gent: ['Gand', 'Ghent'], Brugge: ['Bruges', 'Bruges'], Burgas: ['Bourgas'], Ruse: ['Roussé'],
  Thimphu: ['Thimphou'], "Homyel'": ['Gomel', 'Gomel'], Mahilyow: ['Moguilev', 'Mogilev'], Hrodna: ['Grodno', 'Grodno'], Babruysk: ['Babrouïsk'], Baranovichi: ['Baranavitchy'],
  'Montréal': ['=', 'Montreal'], 'CA:Québec': ['=', 'Quebec City'], 'Zürich': ['Zurich', 'Zurich'], 'Genève': ['=', 'Geneva'], Basel: ['Bâle'], Bern: ['Berne'], 'Bogotá': ['Bogota'],
  Beijing: ['Pékin'], Guangzhou: ['Canton'], Nanjing: ['Nankin'], 'Xi’an': ["Xi'an", "Xi'an"], 'Tai’an': ["Tai'an", "Tai'an"], 'Ürümqi': ['Ürümqi', 'Urumqi'], 'Changshu City': ['Changshu', 'Changshu'], 'Zhu Cheng City': ['Zhucheng', 'Zhucheng'],
  Havana: ['La Havane'], Nicosia: ['Nicosie'], Hamburg: ['Hambourg'], 'Köln': ['Cologne', 'Cologne'], 'Frankfurt am Main': ['Francfort', 'Frankfurt'], Hannover: ['Hanovre', 'Hanover'], 'Nürnberg': ['Nuremberg', 'Nuremberg'],
  Bremen: ['Brême'], Dresden: ['Dresde'], Aachen: ['Aix-la-Chapelle'], Augsburg: ['Augsbourg'], Copenhagen: ['Copenhague'], 'Århus': ['Aarhus', 'Aarhus'],
  'Santiago de los Caballeros': ['Santiago', 'Santiago'], Algiers: ['Alger'], 'Tébessa': ['=', 'Tebessa'], 'Sétif': ['=', 'Setif'], 'Santo Domingo de los Colorados': ['Santo Domingo', 'Santo Domingo'],
  Cairo: ['Le Caire'], Alexandria: ['Alexandrie'], Giza: ['Gizeh'], 'Port Said': ['Port-Saïd'], 'Al Maḩallah al Kubrá': ['El Mahalla', 'El Mahalla'], Luxor: ['Louxor'], 'Asyūţ': ['Assiout', 'Asyut'], Laayoune: ['Laâyoune'],
  'ES:Barcelona': ['Barcelone'], 'ES:Valencia': ['Valence'], Sevilla: ['Séville', 'Seville'], Zaragoza: ['Saragosse'], 'Málaga': ['Malaga', 'Malaga'], 'Las Palmas de Gran Canaria': ['Las Palmas', 'Las Palmas'], 'ES:Córdoba': ['Cordoue'], 'Gijón': ['Gijón', 'Gijón'],
  'Addis Ababa': ['Addis-Abeba'], "Mek'ele": ['Mékélé', 'Mekelle'], 'Nazrēt': ['Nazret', 'Adama'], 'Desē': ['Dessié', 'Dessie'], London: ['Londres'], Edinburgh: ['Édimbourg'], 'Kingston upon Hull': ['Hull', 'Hull'],
  Tbilisi: ['Tbilissi'], Kutaisi: ['Koutaïssi'], Batumi: ['Batoumi'], Athens: ['Athènes'], 'Thessaloníki': ['Thessalonique', 'Thessaloniki'], 'Pátra': ['Patras', 'Patras'], 'Lárisa': ['Larissa', 'Larissa'], 'Irákleion': ['Héraklion', 'Heraklion'],
  'Guatemala City': ['Guatemala'], 'Hagåtña': ['Hagåtña', 'Hagåtña'], Okap: ['Cap-Haïtien', 'Cap-Haïtien'], Jerusalem: ['Jérusalem'], Haifa: ['Haïfa'], Beersheba: ['Beer-Sheva'],
  Mumbai: ['Bombay'], Bengaluru: ['Bangalore'], Kolkata: ['Calcutta'], 'Sūrat': ['Surat', 'Surat'], 'Ludhiāna': ['Ludhiana', 'Ludhiana'], 'Rājkot': ['Rajkot', 'Rajkot'], 'Allahābād': ['Allahabad', 'Prayagraj'], 'Solāpur': ['Solapur', 'Solapur'], 'Alīgarh': ['Aligarh', 'Aligarh'],
  Baghdad: ['Bagdad'], Basrah: ['Bassorah', 'Basra'], Mosul: ['Mossoul'], 'As Sulaymānīyah': ['Souleimaniye', 'Sulaymaniyah'], Tehran: ['Téhéran'], Isfahan: ['Ispahan'], Shiraz: ['Chiraz'], Mashhad: ['Mechhed'],
  'Reykjavík': ['Reykjavik', 'Reykjavik'], Genoa: ['Gênes'], Bologna: ['Bologne'], Catania: ['Catane'], Bishkek: ['Bichkek'], Osh: ['Och'],
  'Hamhŭng': ['Hamhung', 'Hamhung'], 'Namp’o': ['Nampo', 'Nampo'], 'Sunch’ŏn': ['Sunchon', 'Sunchon'], 'Kaesŏng': ['Kaesong', 'Kaesong'], 'Wŏnsan': ['Wonsan', 'Wonsan'], 'Sariwŏn': ['Sariwon', 'Sariwon'], Seoul: ['Séoul'], 'Kuwait City': ['Koweït'],
  Karagandy: ['Karaganda', 'Karaganda'], Shymkent: ['Chimkent'], 'Nur-Sultan': ['Astana', 'Astana'], 'Ust-Kamenogorsk': ['Öskemen', 'Oskemen'], Beirut: ['Beyrouth'], Sidon: ['Saïda'], Tyre: ['Tyr'], 'Nabatîyé et Tahta': ['Nabatieh', 'Nabatieh'],
  'Mişrātah': ['Misrata', 'Misrata'], Tarhuna: ['Tarhounah'], 'Az Zāwīyah': ['Zaouïa', 'Zawiya'], 'Fès': ['=', 'Fez'], Marrakesh: ['Marrakech'], Tangier: ['Tanger'], 'Oujda-Angad': ['Oujda', 'Oujda'], 'Meknès': ['=', 'Meknes'], Chisinau: ['Chișinău', 'Chișinău'], 'Bălţi': ['Bălți', 'Bălți'],
  'Ulan Bator': ['Oulan-Bator', 'Ulaanbaatar'], Yangon: ['Rangoun'], 'Nay Pyi Taw': ['Naypyidaw', 'Naypyidaw'], Macau: ['Macao', 'Macao'], Valletta: ['La Valette'], 'Port Louis': ['Port-Louis'], Male: ['Malé', 'Malé'],
  'Mexico City': ['Mexico'], 'Juárez': ['Ciudad Juárez', 'Ciudad Juárez'], 'León de los Aldama': ['León', 'León'], 'The Hague': ['La Haye'], 'Almere Stad': ['Almere', 'Almere'], Groningen: ['Groningue'], Kathmandu: ['Katmandou'], 'Pātan': ['Patan', 'Patan'], 'Birgañj': ['Birganj', 'Birganj'], 'Dharān': ['Dharan', 'Dharan'],
  'Nouméa': ['=', 'Noumea'], Muscat: ['Mascate'], 'Şalālah': ['Salalah', 'Salalah'], '‘Ibrī': ['Ibri', 'Ibri'], 'Panamá': ['Panama', 'Panama City'], Manila: ['Manille'], 'Cebu City': ['Cebu', 'Cebu'],
  Warsaw: ['Varsovie'], 'Kraków': ['Cracovie', 'Kraków'], 'Khān Yūnis': ['Khan Younès', 'Khan Yunis'], 'Rafaḩ': ['Rafah', 'Rafah'], Nablus: ['Naplouse'], Hebron: ['Hébron'], Lisbon: ['Lisbonne'], 'Asunción': ['Asuncion', 'Asunción'],
  Bucharest: ['Bucarest'], 'Iaşi': ['Iași', 'Iași'], 'Timişoara': ['Timișoara', 'Timișoara'], 'Constanţa': ['Constanța', 'Constanța'], 'Galaţi': ['Galați', 'Galați'], 'Braşov': ['Brașov', 'Brașov'],
  Moscow: ['Moscou'], 'Saint Petersburg': ['Saint-Pétersbourg', 'St. Petersburg'], Novosibirsk: ['Novossibirsk'], Yekaterinburg: ['Iekaterinbourg'], 'Nizhniy Novgorod': ['Nijni Novgorod', 'Nizhny Novgorod'], 'Rostov-na-Donu': ['Rostov-sur-le-Don', 'Rostov-on-Don'], Chelyabinsk: ['Tcheliabinsk'], Ufa: ['Oufa'], Krasnoyarsk: ['Krasnoïarsk'], Voronezh: ['Voronej'],
  Riyadh: ['Riyad'], Jeddah: ['Djeddah'], Mecca: ['La Mecque'], Medina: ['Médine'], 'Ta’if': ['Taëf', 'Taif'], Tabuk: ['Tabouk'], 'Port Sudan': ['Port-Soudan'], 'Al Qadarif': ['Gedaref', 'Gedaref'], 'Göteborg': ['=', 'Gothenburg'], Singapore: ['Singapour'],
  Mogadishu: ['Mogadiscio'], Hargeysa: ['Hargeisa', 'Hargeisa'], Kismayo: ['Kismaayo'], Juba: ['Djouba'], Aleppo: ['Alep'], Damascus: ['Damas'], 'Ḩamāh': ['Hama', 'Hama'], Latakia: ['Lattaquié'], 'Ar Raqqah': ['Raqqa', 'Raqqa'], "N'Djamena": ["N'Djaména", "N'Djamena"],
  Dushanbe: ['Douchanbé'], Khujand: ['Khodjent'], Ashgabat: ['Achgabat'], 'Türkmenabat': ['Türkmenabat', 'Turkmenabat'], 'Daşoguz': ['Dachoguz', 'Dashoguz'], 'Gabès': ['=', 'Gabes'], 'İzmir': ['Izmir', 'Izmir'], 'Nuku‘alofa': ['Nukuʻalofa', 'Nukuʻalofa'],
  'Port of Spain': ["Port-d'Espagne"], 'Taoyuan City': ['Taoyuan', 'Taoyuan'], 'Hualien City': ['Hualien', 'Hualien'], Kyiv: ['Kiev'], Odessa: ['Odessa', 'Odesa'], Zaporizhia: ['Zaporijjia', 'Zaporizhzhia'], 'Kryvyi Rih': ['Kryvyï Rih'], Mykolayiv: ['Mykolaïv', 'Mykolaiv'], Mariupol: ['Marioupol'], Luhansk: ['Louhansk'], Sevastopol: ['Sébastopol'],
  Khmelnytskyi: ['Khmelnytskyï'], Makiyivka: ['Makiïvka', 'Makiivka'], Chernihiv: ['Tchernihiv'], Cherkasy: ['Tcherkassy'], Sumy: ['Soumy'], Zhytomyr: ['Jytomyr'],
  'New York City': ['New York', 'New York'], Philadelphia: ['Philadelphie'], 'Washington, D.C.': ['Washington', 'Washington'], Tashkent: ['Tachkent'], Samarkand: ['Samarcande'], Andijon: ['Andijan', 'Andijan'], Bukhara: ['Boukhara'], Nukus: ['Noukous'], Qarshi: ['Karchi'], 'Qo‘qon': ['Kokand', 'Kokand'],
  'Ho Chi Minh City': ['Hô Chi Minh-Ville'], Hanoi: ['Hanoï'], 'Biên Hòa': ['Bien Hoa', 'Bien Hoa'], 'Huế': ['Hué', 'Hue'], 'Cần Thơ': ['Can Tho', 'Can Tho'], Sanaa: ['Sanaa', "Sana'a"], 'Al Ḩudaydah': ['Hodeïda', 'Hodeidah'], 'Ta‘izz': ['Taëz', 'Taiz'], 'Dhamār': ['Dhamar', 'Dhamar'],
  'Cape Town': ['Le Cap'], Johannesburg: ['Johannesbourg'], 'Port Elizabeth': ['Port Elizabeth', 'Gqeberha'], 'Saint John’s': ["Saint John's", "St. John's"], "Saint George's": ["Saint-Georges", "St. George's"], 'Brasília': ['Brasilia', 'Brasília'],
};
const EUROPE = new Set('AL AD AT BA BE BG BY CH CY CZ DE DK EE ES FI GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' '));
// Villes connues, sous le seuil : on les cherche des yeux sur une carte.
const AUSSI = new Set('US:Boston US:Seattle US:Denver US:Miami US:Atlanta US:Las_Vegas US:Detroit US:New_Orleans US:Minneapolis US:Nashville US:Portland US:Honolulu US:Salt_Lake_City US:Kansas_City US:Anchorage CA:Vancouver CA:Québec CA:Halifax AU:Hobart AU:Darwin CH:Luzern IT:Venice DE:Freiburg AT:Innsbruck'.split(' ').map((x) => x.replace(/_/g, ' ')));

const par = {};
cities.filter((c) => /^PPL(A|A2|A3|A4|C|G|L)?$/.test(c.featureCode) && !SANS.has(c.country + ':' + c.name)).sort((a, b) => b.population - a.population)
  .forEach((c) => (par[c.country] = par[c.country] || []).push(c));
const villes = [], vues = new Set();
for (const [pays, liste] of Object.entries(par)) liste.forEach((c, rang) => {
  const capitale = c.featureCode === 'PPLC', cle = pays + ':' + c.name;
  const garde = AUSSI.has(cle) ? c.population >= 60000 : pays === 'FR' ? c.population >= 45000 : capitale ? c.population >= 1000 : c.population >= (EUROPE.has(pays) ? 250000 : 750000) || (rang < 8 && c.population >= 100000);
  if (!garde || vues.has(cle)) return; // GeoNames répète certaines villes
  vues.add(cle);
  const [f, a] = NOMS[cle] || NOMS[c.name] || [], fr = !f || f === '=' ? c.name : f, en = !a || a === '=' ? c.name : a, [lon, lat] = c.loc.coordinates;
  villes.push([fr, +lon.toFixed(3), +lat.toFixed(3), Math.round(c.population / 1000), capitale ? 1 : 0, pays].concat(en !== fr ? [en] : []));
});
villes.sort((a, b) => b[3] - a[3]);
const js = '/* Blackstart CRM : noms des pays et grandes villes du monde, en français et en anglais (généré par scripts/gen-carte-villes.mjs, ne pas modifier).\n' +
  ' * Villes : GeoNames (CC BY 4.0) via all-the-cities. pays : nom de Natural Earth → français (\'\' : sans nom) ; anglais : s\'il est abrégé ;\n' +
  ' * villes : [français, longitude, latitude, population en milliers, capitale, pays, anglais s\'il diffère]. */\n' +
  'window.bsCarteNoms = ' + JSON.stringify({ pays: PAYS, anglais: ANGLAIS, villes }) + ';\n';
writeFileSync(new URL('../app/modules/bs-carte-villes.js', import.meta.url), js);
console.log(villes.length + ' villes, ' + (js.length / 1024).toFixed(0) + ' Ko');
