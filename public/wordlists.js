// Passphrase word lists by theme: five themes in each interface language, 80
// words a theme, no word twice inside a theme. A theme is the reader's choice
// for fun and memory, and the generator says what it costs: 80 words is 6.3
// bits a word. The default list is the large one of public/words/<lang>.txt
// (12.9 bits a word in English, 11.7 in Russian), loaded by generator.js.
// Uzbek has the themes only, Tilmoch's translation of the Russian ones (1.10.0):
// a word the translator gave as two words or twice replaced by hand, o‘ and g‘
// with the plain apostrophe a keyboard types (o'rik), since a passphrase is
// typed, not read; without a large list its default is every theme together.
// The theme names are in public/locales/.
export const WORDLISTS = {
  ru: {
    nature: [
      'Дуб','Берёза','Сосна','Ель','Ива','Вяз','Ясень','Бук','Липа','Каштан',
      'Ромашка','Роза','Лилия','Фиалка','Подсолнух','Лаванда','Мак','Тюльпан','Орхидея','Ирис',
      'Родник','Водопад','Ледник','Залив','Пролив','Дельта','Устье','Исток','Порог','Каскад',
      'Дождь','Снег','Град','Иней','Роса','Листопад','Цветение','Прилив','Отлив','Засуха',
      'Гром','Вихрь','Ураган','Тайфун','Смерч','Муссон','Пассат','Циклон','Бора','Мистраль',
      'Коралл','Агат','Жемчуг','Малахит','Топаз','Аметист','Изумруд','Нефрит','Обсидиан','Базальт',
      'Магма','Глина','Песок','Мрамор','Сланец','Кварц','Слюда','Кремень','Мел','Пемза',
      'Мох','Папоротник','Лишайник','Хвоя','Камыш','Тростник','Плющ','Лиана','Бамбук','Баобаб'
    ],
    space: [
      'Галактика','Туманность','Квазар','Пульсар','Нейтрон','Протон','Фотон','Плазма','Орбита','Затмение',
      'Меркурий','Венера','Марс','Юпитер','Сатурн','Уран','Нептун','Плутон','Церера','Эрида',
      'Сириус','Вега','Альтаир','Денеб','Бетельгейзе','Ригель','Антарес','Капелла','Альдебаран','Арктур',
      'Андромеда','Орион','Кассиопея','Персей','Цефей','Лира','Лебедь','Стрелец','Скорпион','Близнецы',
      'Астероид','Болид','Метеор','Апогей','Перигей','Зенит','Эклиптика','Сингулярность','Горизонт','Аккреция',
      'Космонавт','Скафандр','Телескоп','Спутник','Ракета','Шаттл','Стыковка','Невесомость','Вакуум','Ионосфера',
      'Сверхновая','Красный','Белый','Карлик','Гигант','Нейтронная','Чёрная','Дыра','Кольцо','Спираль',
      'Реголит','Кратер','Риголь','Каллисто','Европа','Титан','Ганимед','Тритон','Харон','Ио'
    ],
    food: [
      'Пирог','Борщ','Каша','Блин','Пельмень','Вареник','Сырник','Кулебяка','Расстегай','Окрошка',
      'Яблоко','Вишня','Слива','Груша','Персик','Абрикос','Малина','Клюква','Смородина','Черника',
      'Корица','Ваниль','Шафран','Имбирь','Мускат','Базилик','Тимьян','Розмарин','Кардамон','Куркума',
      'Мёд','Масло','Сливки','Творог','Кефир','Ряженка','Сметана','Простокваша','Айран','Кумыс',
      'Хлеб','Багет','Круассан','Чиабатта','Лаваш','Каравай','Калач','Бублик','Пончик','Крендель',
      'Миндаль','Фундук','Грецкий','Кешью','Фисташка','Арахис','Кокос','Каштан','Кедровый','Пекан',
      'Чай','Кофе','Какао','Компот','Морс','Кисель','Сбитень','Квас','Лимонад','Смузи',
      'Тыква','Свёкла','Морковь','Репа','Редис','Капуста','Огурец','Томат','Перец','Баклажан'
    ],
    animals: [
      'Барсук','Бобр','Выдра','Горностай','Соболь','Куница','Норка','Хорёк','Ласка','Песец',
      'Рысь','Пума','Леопард','Гепард','Ягуар','Лев','Волк','Лис','Шакал','Койот',
      'Фламинго','Пеликан','Цапля','Аист','Журавль','Альбатрос','Буревестник','Чайка','Баклан','Пингвин',
      'Кондор','Грифон','Беркут','Сокол','Коршун','Лунь','Канюк','Пустельга','Филин','Неясыть',
      'Дельфин','Касатка','Нарвал','Белуга','Морж','Тюлень','Ламантин','Акула','Скат','Мурена',
      'Хамелеон','Игуана','Варан','Кобра','Питон','Удав','Гадюка','Гекон','Тритон','Аксолотль',
      'Мустанг','Аппалуза','Бизон','Зубр','Як','Лось','Олень','Косуля','Антилопа','Газель',
      'Колибри','Иволга','Щегол','Снегирь','Свиристель','Зяблик','Дрозд','Скворец','Жаворонок','Соловей'
    ],
    mythology: [
      'Перун','Велес','Сварог','Даждьбог','Стрибог','Мокошь','Лада','Ярило','Хорс','Симаргл',
      'Зевс','Афина','Аполлон','Артемида','Гермес','Гефест','Арес','Посейдон','Деметра','Дионис',
      'Один','Тор','Локи','Фрейя','Бальдр','Хеймдалль','Тюр','Браги','Идунн','Скади',
      'Анубис','Осирис','Исида','Гор','Тот','Ра','Сехмет','Баст','Нут','Маат',
      'Феникс','Грифон','Единорог','Дракон','Василиск','Химера','Минотавр','Кентавр','Сфинкс','Гидра',
      'Мьёльнир','Экскалибур','Эгида','Трезубец','Гунгнир','Каладболг','Дуриндана','Кусанаги','Ваджра','Нарсил',
      'Олимп','Асгард','Вальхалла','Авалон','Шамбала','Беловодье','Ирий','Эльдорадо','Атлантида','Лемурия',
      'Валькирия','Берсерк','Амазонка','Титан','Циклоп','Нимфа','Сирена','Наяда','Дриада','Сильфида'
    ]
  },
  en: {
    nature: [
      'Oak','Birch','Pine','Spruce','Willow','Elm','Ash','Beech','Linden','Chestnut',
      'Daisy','Rose','Lily','Violet','Lavender','Poppy','Tulip','Orchid','Iris','Aster',
      'Spring','Waterfall','Bay','Strait','Delta','Estuary','Rapids','Cascade','Creek','Inlet',
      'Rain','Snow','Hail','Frost','Dew','Autumn','Bloom','Tide','Ebb','Drought',
      'Squall','Whirlwind','Hurricane','Typhoon','Tornado','Monsoon','Tradewind','Cyclone','Mistral','Sirocco',
      'Coral','Agate','Pearl','Malachite','Topaz','Amethyst','Emerald','Jade','Obsidian','Basalt',
      'Magma','Clay','Sand','Marble','Slate','Quartz','Mica','Flint','Chalk','Pumice',
      'Moss','Fern','Lichen','Thistle','Reed','Bracken','Ivy','Bamboo','Baobab','Clover'
    ],
    space: [
      'Galaxy','Nebula','Quasar','Pulsar','Neutron','Proton','Photon','Plasma','Orbit','Eclipse',
      'Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Ceres','Eris',
      'Sirius','Vega','Altair','Deneb','Betelgeuse','Rigel','Antares','Capella','Aldebaran','Arcturus',
      'Andromeda','Orion','Cassiopeia','Perseus','Cepheus','Lyra','Cygnus','Pegasus','Aquila','Centaurus',
      'Rocket','Shuttle','Station','Probe','Rover','Lander','Capsule','Module','Satellite','Telescope',
      'Meteor','Asteroid','Meteorite','Cosmos','Vacuum','Gravity','Spectrum','Redshift','Supernova','Corona',
      'Titan','Europa','Ganymede','Callisto','Io','Triton','Phobos','Deimos','Charon','Enceladus',
      'Astronaut','Cosmonaut','Orbiter','Launch','Countdown','Payload','Airlock','Booster','Starlight','Lightyear'
    ],
    food: [
      'Bread','Bagel','Muffin','Pretzel','Waffle','Pancake','Croissant','Biscuit','Scone','Toast',
      'Mango','Papaya','Lemon','Lime','Cherry','Plum','Peach','Pear','Grape','Melon',
      'Banana','Kiwi','Fig','Quince','Apricot','Guava','Lychee','Coconut','Pomegranate','Raspberry',
      'Carrot','Potato','Tomato','Onion','Garlic','Radish','Pumpkin','Turnip','Celery','Spinach',
      'Basil','Thyme','Cumin','Saffron','Paprika','Nutmeg','Vanilla','Cinnamon','Oregano','Clove',
      'Honey','Cocoa','Caramel','Toffee','Fudge','Nougat','Praline','Marzipan','Truffle','Sorbet',
      'Pasta','Risotto','Noodle','Dumpling','Taco','Burrito','Sushi','Ramen','Curry','Pilaf',
      'Yogurt','Cream','Kefir','Brie','Gouda','Feta','Cheddar','Mozzarella','Ricotta','Tofu'
    ],
    animals: [
      'Badger','Beaver','Otter','Ermine','Sable','Marten','Mink','Ferret','Weasel','Wolverine',
      'Lynx','Puma','Leopard','Cheetah','Jaguar','Lion','Wolf','Fox','Jackal','Coyote',
      'Flamingo','Pelican','Heron','Stork','Crane','Albatross','Petrel','Gull','Cormorant','Penguin',
      'Condor','Osprey','Kite','Harrier','Buzzard','Kestrel','Vulture','Goshawk','Kingfisher','Puffin',
      'Orca','Narwhal','Beluga','Walrus','Seal','Manatee','Shark','Stingray','Moray','Octopus',
      'Chameleon','Iguana','Komodo','Cobra','Python','Boa','Viper','Gecko','Newt','Axolotl',
      'Bison','Yak','Moose','Deer','Antelope','Gazelle','Zebra','Giraffe','Camel','Llama',
      'Hummingbird','Oriole','Goldfinch','Bullfinch','Waxwing','Chaffinch','Thrush','Starling','Lark','Nightingale'
    ],
    mythology: [
      'Perun','Veles','Svarog','Dazhbog','Stribog','Mokosh','Lada','Yarilo','Khors','Simargl',
      'Zeus','Athena','Apollo','Artemis','Hermes','Hephaestus','Ares','Poseidon','Demeter','Dionysus',
      'Odin','Thor','Loki','Freya','Baldur','Heimdall','Tyr','Bragi','Idun','Skadi',
      'Anubis','Osiris','Isis','Horus','Thoth','Ra','Sekhmet','Bastet','Nut','Maat',
      'Griffin','Unicorn','Wyvern','Basilisk','Chimera','Minotaur','Centaur','Sphinx','Hydra','Kraken',
      'Mjolnir','Excalibur','Aegis','Trident','Gungnir','Caladbolg','Durendal','Kusanagi','Vajra','Narsil',
      'Olympus','Asgard','Valhalla','Avalon','Shambhala','Belovodye','Iriy','Eldorado','Atlantis','Lemuria',
      'Valkyrie','Berserker','Amazon','Titan','Cyclops','Nymph','Siren','Naiad','Dryad','Sylph'
    ]
  },
  uz: {
    default: [
      'Momaqaldiroq','Alanga','Shamol','Bulut','Qoya','Daryo',"To'lqin",'Uchqun','Qasr',"Ko'prik",
      "So'qmoq","Ko'l",'Ayiq','Burgut',"Yo'lbars",'Boyqush','Yulduz','Oy','Quyosh','Kometa',
      'Langar','Mayoq','Yelkan','Kedr',"To'fon","Ko'chki",'Shabada','Tuman','Tong','Shafaq',
      'Tepalik',"Cho'qqi",'Sapfir','Yoqut','Kahrabo','Kristal','Granit','Opal','Terak','Zarang',
      'Bahodir',"Qal'a",'Soqchilik','Bandargoh',"Qarg'a",'Pantera','Delfin',"Qarchig'ay","Bo'ron",'Buran',
      "Izg'irin","Jilg'a",'Sahar','Yalanglik','Daraxtzor','Dara','Kanyon','Jarlik','Plato','Dovon',
      'Voha','Dasht','Tayga','Savanna','Preriya','Fyord','Laguna','Arxipelag','Aysberg','Vulqon',
      'Chaqmoq','Kamalak','Polyaris','Zenit','Nadir','Ekvator','Meridian','Ufq','Chegara','Soqchi'
    ],
    nature: [
      'Eman','Qayin',"Qarag'ay","Qoraqarag'ay",'Tol',"Qayrag'och",'Shumtol','Qoraqayin',"Jo'ka",'Kashtan',
      'Moychechak','Atirgul','Nilufar','Binafsha','Kungaboqar','Lavanda',"Qizg'aldoq",'Lola','Orxideya','Gulsapsar',
      'Buloq','Sharshara','Muzlik',"Ko'rfaz","Bo'g'oz",'Delta','Irmoq','Manba','Ostona','Kaskad',
      "Yomg'ir",'Qor',"Do'l",'Qirov','Shudring','Xazonrezgi','Gullash','Toshqin','Sayozlik',"Qurg'oqchilik",
      'Momaqaldiroq','Girdob','Dovul','Tayfun','Quyun','Musson','Passat','Siklon','Bora','Mistral',
      'Marjon','Aqiq','Dur','Malaxit','Topaz','Ametist','Zumrad','Nefrit','Obsidian','Bazalt',
      'Magma','Loy','Qum','Marmar','Slanets','Kvars','Slyuda','Chaqmoqtosh',"Bo'r",'Pemza',
      "Yo'sin",'Qirqquloq','Lishaynik','Ignabarg','Qamish','Shakarqamish','Chirmovuq','Liana','Bambuk','Baobab'
    ],
    space: [
      'Galaktika','Tumanlik','Kvazar','Pulsar','Neytron','Proton','Foton','Plazma','Orbita','Tutilish',
      'Merkuriy','Venera','Mars','Yupiter','Saturn','Uran','Neptun','Pluton','Serera','Erida',
      'Sirius','Vega','Altair','Deneb','Betelgeyze','Rigel','Antares','Kapella','Aldebaran','Arktur',
      'Andromeda','Orion','Kassiopeya','Persey','Sefey','Lira','Oqqush','Qavs','Chayon','Egizaklar',
      'Asteroid','Bolid','Meteor','Apogey','Perigey','Zenit','Ekliptika','Singulyarlik','Ufq','Akkretsiya',
      'Kosmonavt','Skafandr','Teleskop',"Yo'ldosh",'Raketa','Shattl','Tutashuv','Vaznsizlik','Vakuum','Ionosfera',
      'Nova','Qizil','Oq','Mitti','Gigant','Kvark','Qora','Tuynuk','Halqa','Spiral',
      'Regolit','Krater','Rigol','Kallisto','Yevropa','Titan','Ganimed','Triton','Xaron','Io'
    ],
    food: [
      'Pirog','Borsh',"Bo'tqa",'Quymoq','Chuchvara','Varenik','Sirnik','Kulebyaka','Rasstegay','Okroshka',
      'Olma','Olcha',"Olxo'ri",'Nok','Shaftoli',"O'rik",'Malina','Klyukva',"Qorag'at",'Chernika',
      'Dolchin','Vanil',"Za'faron",'Zanjabil','Muskat','Rayhon',"Tog'jambil",'Kashnich','Kardamon','Zarchava',
      'Asal',"Sariyog'",'Qaymoq','Tvorog','Kefir','Ryajenka','Smetana','Qatiq','Ayron','Qimiz',
      'Non','Baget','Kruassan','Chiabatta','Lavash','Karavay','Kalach','Bublik','Ponchik','Krendel',
      'Bodom','Funduk',"Yong'oq",'Keshyu','Pista',"Yeryong'oq",'Kokos','Kashtan','Jiyda','Pekan',
      'Choy','Qahva','Kakao','Kompot','Mors','Kisel','Sbiten','Kvas','Limonad','Smuzi',
      'Qovoq','Lavlagi','Sabzi',"Sholg'om",'Rediska','Karam','Bodring','Pomidor','Qalampir','Baqlajon'
    ],
    animals: [
      "Bo'rsiq",'Qunduz','Suvsar','Tipratikan','Sobol','Olmaxon','Sichqon','Sassiqkuzan','Latcha','Quyon',
      'Silovsin','Puma','Qoplon','Gepard','Yaguar','Sher',"Bo'ri",'Tulki',"Chiyabo'ri",'Koyot',
      'Flamingo','Birqozon','Qarqara','Laylak','Turna','Albatros',"Bo'ronqush",'Chayka','Qoravoy','Pingvin',
      'Kondor','Grif','Burgut','Lochin','Kalxat',"Bo'ktargi",'Sor','Kuyka','Ukki',"Boyo'g'li",
      'Delfin','Kasatka','Narval','Beluga','Morj','Tyulen','Lamantin','Akula','Skat','Murena',
      'Buqalamun','Iguana','Echkemar','Kobra','Piton','Anakonda','Toshbaqa','Gekkon','Triton','Aksolotl',
      'Tulpor','Appaluza','Bizon','Zubr',"Qo'tos",'Los',"Bug'u",'Yelik','Antilopa','Jayron',
      'Kolibri',"Zarg'aldoq","Sa'va","Qizilto'sh",'Svirestel','Zyablik','Qorayaloq',"Chug'urchiq","To'rg'ay",'Bulbul'
    ],
    mythology: [
      'Perun','Veles','Svarog','Dajdbog','Stribog','Mokosh','Lada','Yarilo','Xors','Simargl',
      'Zevs','Afina','Apollon','Artemida','Germes','Gefest','Ares','Poseydon','Demetra','Dionis',
      'Odin','Tor','Loki','Freyya','Baldr','Xeymdall','Tyur','Bragi','Idunn','Skadi',
      'Anubis','Osiris','Isida','Gor','Tot','Ra','Sexmet','Bast','Nut','Maat',
      'Qaqnus','Grifon','Yakkashox','Ajdar','Vasilisk','Ximera','Minotavr','Kentavr','Sfinks','Gidra',
      'Myolnir','Ekskalibur','Egida','Alpomish','Gungnir','Kaladbolg','Durindana','Kusanagi','Vajra','Narsil',
      'Olimp','Asgard','Valxalla','Avalon','Shambala','Belovodye','Iriy','Eldorado','Atlantida','Lemuriya',
      'Valkiriya','Berserk','Amazonka','Titan','Siklop','Nimfa','Sirena','Nayada','Driada','Silfida'
    ]
  },
  uz: {
    nature: [
      'Eman','Qayin',"Qarag'ay","Qoraqarag'ay",'Tol',"Qayrag'och",'Shumtol','Qoraqayin',"Jo'ka",'Kashtan',
      'Moychechak','Atirgul','Nilufar','Binafsha','Kungaboqar','Lavanda',"Qizg'aldoq",'Lola','Orxideya','Gulsapsar',
      'Buloq','Sharshara','Muzlik',"Ko'rfaz","Bo'g'oz",'Delta','Irmoq','Manba','Ostona','Kaskad',
      "Yomg'ir",'Qor',"Do'l",'Qirov','Shudring','Xazonrezgi','Gullash','Toshqin','Sayozlik',"Qurg'oqchilik",
      'Momaqaldiroq','Girdob','Dovul','Tayfun','Quyun','Musson','Passat','Siklon','Bora','Mistral',
      'Marjon','Aqiq','Dur','Malaxit','Topaz','Ametist','Zumrad','Nefrit','Obsidian','Bazalt',
      'Magma','Loy','Qum','Marmar','Slanets','Kvars','Slyuda','Chaqmoqtosh',"Bo'r",'Pemza',
      "Yo'sin",'Qirqquloq','Lishaynik','Ignabarg','Qamish','Shakarqamish','Chirmovuq','Liana','Bambuk','Baobab'
    ],
    space: [
      'Galaktika','Tumanlik','Kvazar','Pulsar','Neytron','Proton','Foton','Plazma','Orbita','Tutilish',
      'Merkuriy','Venera','Mars','Yupiter','Saturn','Uran','Neptun','Pluton','Serera','Erida',
      'Sirius','Vega','Altair','Deneb','Betelgeyze','Rigel','Antares','Kapella','Aldebaran','Arktur',
      'Andromeda','Orion','Kassiopeya','Persey','Sefey','Lira','Oqqush','Qavs','Chayon','Egizaklar',
      'Asteroid','Bolid','Meteor','Apogey','Perigey','Zenit','Ekliptika','Singulyarlik','Ufq','Akkretsiya',
      'Kosmonavt','Skafandr','Teleskop',"Yo'ldosh",'Raketa','Shattl','Tutashuv','Vaznsizlik','Vakuum','Ionosfera',
      'Nova','Qizil','Oq','Mitti','Gigant','Kvark','Qora','Tuynuk','Halqa','Spiral',
      'Regolit','Krater','Rigol','Kallisto','Yevropa','Titan','Ganimed','Triton','Xaron','Io'
    ],
    food: [
      'Pirog','Borsh',"Bo'tqa",'Quymoq','Chuchvara','Varenik','Sirnik','Kulebyaka','Rasstegay','Okroshka',
      'Olma','Olcha',"Olxo'ri",'Nok','Shaftoli',"O'rik",'Malina','Klyukva',"Qorag'at",'Chernika',
      'Dolchin','Vanil',"Za'faron",'Zanjabil','Muskat','Rayhon',"Tog'jambil",'Kashnich','Kardamon','Zarchava',
      'Asal',"Sariyog'",'Qaymoq','Tvorog','Kefir','Ryajenka','Smetana','Qatiq','Ayron','Qimiz',
      'Non','Baget','Kruassan','Chiabatta','Lavash','Karavay','Kalach','Bublik','Ponchik','Krendel',
      'Bodom','Funduk',"Yong'oq",'Keshyu','Pista',"Yeryong'oq",'Kokos','Kashtan','Jiyda','Pekan',
      'Choy','Qahva','Kakao','Kompot','Mors','Kisel','Sbiten','Kvas','Limonad','Smuzi',
      'Qovoq','Lavlagi','Sabzi',"Sholg'om",'Rediska','Karam','Bodring','Pomidor','Qalampir','Baqlajon'
    ],
    animals: [
      "Bo'rsiq",'Qunduz','Suvsar','Tipratikan','Sobol','Olmaxon','Sichqon','Sassiqkuzan','Latcha','Quyon',
      'Silovsin','Puma','Qoplon','Gepard','Yaguar','Sher',"Bo'ri",'Tulki',"Chiyabo'ri",'Koyot',
      'Flamingo','Birqozon','Qarqara','Laylak','Turna','Albatros',"Bo'ronqush",'Chayka','Qoravoy','Pingvin',
      'Kondor','Grif','Burgut','Lochin','Kalxat',"Bo'ktargi",'Sor','Kuyka','Ukki',"Boyo'g'li",
      'Delfin','Kasatka','Narval','Beluga','Morj','Tyulen','Lamantin','Akula','Skat','Murena',
      'Buqalamun','Iguana','Echkemar','Kobra','Piton','Anakonda','Toshbaqa','Gekkon','Triton','Aksolotl',
      'Tulpor','Appaluza','Bizon','Zubr',"Qo'tos",'Los',"Bug'u",'Yelik','Antilopa','Jayron',
      'Kolibri',"Zarg'aldoq","Sa'va","Qizilto'sh",'Svirestel','Zyablik','Qorayaloq',"Chug'urchiq","To'rg'ay",'Bulbul'
    ],
    mythology: [
      'Perun','Veles','Svarog','Dajdbog','Stribog','Mokosh','Lada','Yarilo','Xors','Simargl',
      'Zevs','Afina','Apollon','Artemida','Germes','Gefest','Ares','Poseydon','Demetra','Dionis',
      'Odin','Tor','Loki','Freyya','Baldr','Xeymdall','Tyur','Bragi','Idunn','Skadi',
      'Anubis','Osiris','Isida','Gor','Tot','Ra','Sexmet','Bast','Nut','Maat',
      'Qaqnus','Grifon','Yakkashox','Ajdar','Vasilisk','Ximera','Minotavr','Kentavr','Sfinks','Gidra',
      'Myolnir','Ekskalibur','Egida','Alpomish','Gungnir','Kaladbolg','Durindana','Kusanagi','Vajra','Narsil',
      'Olimp','Asgard','Valxalla','Avalon','Shambala','Belovodye','Iriy','Eldorado','Atlantida','Lemuriya',
      'Valkiriya','Berserk','Amazonka','Titan','Siklop','Nimfa','Sirena','Nayada','Driada','Silfida'
    ]
  }
};

export const MNEMONIC_ACTIONS = {
  ru: ['обрушилась на', 'летит к', 'зовёт', 'сияет рядом с', 'защищает', 'встречает'],
  en: ['crashes into', 'flies to', 'calls', 'shines next to', 'guards', 'meets'],
  uz: ['yonida', 'ustida', 'ortida', 'oldida', 'ichida', 'tepasida']
};
