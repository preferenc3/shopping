const NOW = '2026-12-23T12:00:00.000Z';

export const SEED_PRODUCTS = [
  { id: 'paine_franzela', nameRo: 'Pâine Franzelă Albă', nameRu: 'Хлеб белый батон', nameEn: 'White Sliced Bread', category: 'bakery', unit: '400 g', brand: 'Franzeluța', emoji: '🍞', accent: '#f59e0b', searchKeywords: 'paine painea franzele franzela bread hleb', imageUrl: 'https://img1.zakaz.md/bdc58f75f7ba40feacbea72aa6e74368/1737087823-s350x350.jpg', updatedAt: NOW },
  { id: 'covrigi_mac', nameRo: 'Covrigi cu mac', nameRu: 'Сушки с маком', nameEn: 'Poppy Seed Pretzels', category: 'bakery', unit: '300 g', brand: 'Panilino', emoji: '🥨', accent: '#d97706', searchKeywords: 'covrigi patiserie sushki', imageUrl: 'https://img1.zakaz.md/056961fc7f024683a36dad4fcb8ab45d/1773643837-s350x350.jpg', updatedAt: NOW },
  { id: 'lavash_armenesc', nameRo: 'Lavaș armeneasc', nameRu: 'Лаваш армянский', nameEn: 'Armenian Flatbread', category: 'bakery', unit: '3 buc', brand: 'Local', emoji: '🫓', accent: '#ea580c', searchKeywords: 'lavash lipie', imageUrl: 'https://img1.zakaz.md/7cf1de0d098744eebb414c57226e77ca/1753977620-s350x350.jpg', updatedAt: NOW },
  { id: 'lapte_jlc_25', nameRo: 'Lapte JLC 2.5%', nameRu: 'Молоко JLC 2.5%', nameEn: 'JLC Milk 2.5%', category: 'dairy', unit: '1 L', brand: 'JLC', emoji: '🥛', accent: '#0ea5e9', searchKeywords: 'lapte moloko milk jlc', imageUrl: 'https://img1.zakaz.md/4cfd6fa34e924b0d9cd1883ae7a7e8cd/1712048232-s350x350.jpg', updatedAt: NOW },
  { id: 'smantana_alba_20', nameRo: 'Smântână Alba 20%', nameRu: 'Сметана Alba 20%', nameEn: 'Alba Sour Cream 20%', category: 'dairy', unit: '350 g', brand: 'Alba', emoji: '🥣', accent: '#38bdf8', searchKeywords: 'smantana smetana alba lactat', imageUrl: 'https://img1.zakaz.md/1d7fd8a7b6f84507a74c83c2a8af55a7/1757322128-s350x350.jpg', updatedAt: NOW },
  { id: 'unt_president_82', nameRo: 'Unt Présidente 82%', nameRu: 'Масло Président 82%', nameEn: 'Président Butter 82%', category: 'dairy', unit: '200 g', brand: 'Président', emoji: '🧈', accent: '#eab308', searchKeywords: 'unt maslo butter', imageUrl: 'https://img1.zakaz.md/upload.version_1.0.026c1c6f350dccc6c8e3b42d7b9f2afe.350x350.jpeg', updatedAt: NOW },
  { id: 'oua_gaina_10', nameRo: 'Ouă de găină C1', nameRu: 'Яйца куриные C1', nameEn: 'Chicken Eggs (10 pcs)', category: 'dairy', unit: '10 buc', brand: 'Avicola', emoji: '🥚', accent: '#f97316', searchKeywords: 'oua eggs iaita', imageUrl: 'https://img1.zakaz.md/a7f8e3ee8218448cba0ef201698c556c/1753178908-s350x350.jpg', updatedAt: NOW },
  { id: 'branza_vaci_5', nameRo: 'Brânză de vaci 5%', nameRu: 'Творог 5%', nameEn: 'Cottage Cheese 5%', category: 'dairy', unit: '300 g', brand: 'Latti', emoji: '🧀', accent: '#0284c7', searchKeywords: 'branza tvorog cheese', imageUrl: 'https://img1.zakaz.md/486beaef4e274372aef76e36c86d3ba1/1792587362-s350x350.jpg', updatedAt: NOW },
  { id: 'iaurt_grecesc', nameRo: 'Iaurt Grecesc 2%', nameRu: 'Греческий йогурт 2%', nameEn: 'Greek Yogurt 2%', category: 'dairy', unit: '400 g', brand: 'Danone', emoji: '🍨', accent: '#06b6d4', searchKeywords: 'iaurt yogurt iogurt', imageUrl: 'https://img1.zakaz.md/27405552d93b45eb9a1de34bb08deb27/1737976175-s350x350.jpg', updatedAt: NOW },
  { id: 'mere_golden', nameRo: 'Mere Golden Moldova', nameRu: 'Яблоки Голден', nameEn: 'Golden Apples', category: 'produce', unit: '1 kg', brand: 'Local', emoji: '🍏', accent: '#84cc16', searchKeywords: 'mere apples iabloki fructe', imageUrl: 'https://img1.zakaz.md/upload.version_1.0.dcb52621959c6a65a166a40b3d0ac939.350x350.jpeg', updatedAt: NOW },
  { id: 'banane_ecuador', nameRo: 'Banane', nameRu: 'Бананы', nameEn: 'Bananas', category: 'produce', unit: '1 kg', brand: 'Import', emoji: '🍌', accent: '#facc15', searchKeywords: 'banane banana fructe', imageUrl: 'https://img1.zakaz.md/d5f3d823f3934f03814b119772b7da3e/1756287939-s350x350.jpg', updatedAt: NOW },
  { id: 'cartofi_albi', nameRo: 'Cartofi de masă', nameRu: 'Картофель', nameEn: 'White Potatoes', category: 'produce', unit: '1 kg', brand: 'Moldova', emoji: '🥔', accent: '#a16207', searchKeywords: 'cartofi potato kartofel legume', imageUrl: 'https://img1.zakaz.md/81918cf709f34f6db7060fd4ac1e5e70/1792568870-s350x350.jpg', updatedAt: NOW },
  { id: 'rosii_sera', nameRo: 'Roșii de seră', nameRu: 'Помидоры тепличные', nameEn: 'Greenhouse Tomatoes', category: 'produce', unit: '1 kg', brand: 'Local', emoji: '🍅', accent: '#ef4444', searchKeywords: 'rosii pomidori tomatoes legume', imageUrl: 'https://img1.zakaz.md/a1e4d32109d94f088e7690a17e87b8ef/1710835295-s350x350.jpg', updatedAt: NOW },
  { id: 'ceapa_galbena', nameRo: 'Ceapă galbenă', nameRu: 'Лук репчатый', nameEn: 'Yellow Onions', category: 'produce', unit: '1 kg', brand: 'Local', emoji: '🧅', accent: '#ca8a04', searchKeywords: 'ceapa luk onion legume', imageUrl: 'https://img1.zakaz.md/f61cc1623f544de9a6f2d4c4dc61ce73/1792568870-s350x350.jpg', updatedAt: NOW },
  { id: 'fileu_pui', nameRo: 'Piept de pui fileu', nameRu: 'Филе куриное', nameEn: 'Chicken Breast Fillet', category: 'meat', unit: '1 kg', brand: 'Floreni', emoji: '🍗', accent: '#f43f5e', searchKeywords: 'pui carne fileu kurita chicken', imageUrl: 'https://img1.zakaz.md/upload.version_1.0.bebd7d7fbe67ae388a55135233c80f87.350x350.jpeg', updatedAt: NOW },
  { id: 'salam_doctor', nameRo: 'Salam Doctorskaya', nameRu: 'Колбаса Докторская', nameEn: 'Boiled Sausage', category: 'meat', unit: '400 g', brand: 'Rogob', emoji: '🥩', accent: '#e11d48', searchKeywords: 'salam mezel kolbasa rogob', imageUrl: 'https://img1.zakaz.md/fa39084de0de46ebb4ac657e3dfdc8c5/1728968069-s350x350.jpg', updatedAt: NOW },
  { id: 'crenvursti_pui', nameRo: 'Crenvurști de pui', nameRu: 'Сосиски куриные', nameEn: 'Chicken Sausages', category: 'meat', unit: '450 g', brand: 'Carmez', emoji: '🌭', accent: '#fb7185', searchKeywords: 'crenvursti sosiski sausage', imageUrl: 'https://img1.zakaz.md/5b0f905c29a24e968e3a32db52068ddb/1710511385-s350x350.jpg', updatedAt: NOW },
  { id: 'ulei_floarea', nameRo: 'Ulei floarea-soarelui', nameRu: 'Масло подсолнечное', nameEn: 'Sunflower Oil', category: 'pantry', unit: '1 L', brand: 'Floris', emoji: '🌻', accent: '#f59e0b', searchKeywords: 'ulei maslo oil floris', imageUrl: 'https://img1.zakaz.md/249c183ccfe4449689f5b492aabfa84b/1778472276-s350x350.jpg', updatedAt: NOW },
  { id: 'zahar_alb', nameRo: 'Zahăr alb cristal', nameRu: 'Сахар белый', nameEn: 'White Sugar', category: 'pantry', unit: '1 kg', brand: 'Sudzucker', emoji: '🧂', accent: '#94a3b8', searchKeywords: 'zahar sahar sugar', imageUrl: 'https://img1.zakaz.md/2f2c817e8a3f4255bb90c4bd32fbbc57/1753698145-s350x350.jpg', updatedAt: NOW },
  { id: 'faina_grau', nameRo: 'Făină de grâu superioară', nameRu: 'Мука пшеничная высший сорт', nameEn: 'All-Purpose Wheat Flour', category: 'pantry', unit: '2 kg', brand: 'Măiastra', emoji: '🌾', accent: '#d97706', searchKeywords: 'faina muka flour', imageUrl: 'https://img1.zakaz.md/e5eac500498a41d3a8030a10c2a313f8/1753165286-s350x350.jpg', updatedAt: NOW },
  { id: 'orez_rotund', nameRo: 'Orez bob rotund', nameRu: 'Рис круглозерный', nameEn: 'Round Grain Rice', category: 'pantry', unit: '900 g', brand: 'Panzani', emoji: '🍚', accent: '#64748b', searchKeywords: 'orez ris rice', imageUrl: 'https://img1.zakaz.md/b86036be822e4b37b163628f9a1ac2c4/1774441734-s350x350.jpg', updatedAt: NOW },
  { id: 'paste_spaghetti', nameRo: 'Paste Spaghetti nr.5', nameRu: 'Макароны Спагетти №5', nameEn: 'Spaghetti Pasta No.5', category: 'pantry', unit: '500 g', brand: 'Barilla', emoji: '🍝', accent: '#1d4ed8', searchKeywords: 'paste macaroane spaghetti', imageUrl: 'https://img1.zakaz.md/5753cd310a1e4f38a979246239f89305/1747622304-s350x350.jpg', updatedAt: NOW },
  { id: 'hrisca_mold', nameRo: 'Hrișcă boabe', nameRu: 'Гречка ядрица', nameEn: 'Buckwheat Groats', category: 'pantry', unit: '800 g', brand: 'Local', emoji: '🥣', accent: '#92400e', searchKeywords: 'hrisca grechka buckwheat', imageUrl: 'https://img1.zakaz.md/a727d787b9454b5884494084a087c35d/1747279453-s350x350.jpg', updatedAt: NOW },
  { id: 'milka_100', nameRo: 'Ciocolată Milka Lapte Alpin', nameRu: 'Шоколад Milka Альпийское молоко', nameEn: 'Milka Alpine Milk Chocolate', category: 'sweets', unit: '100 g', brand: 'Milka', emoji: '🍫', accent: '#7c3aed', searchKeywords: 'ciocolata milka shokolad dulciuri', imageUrl: 'https://img1.zakaz.md/90f1f64f3c604d388e31942497c58e80/1753178908-s350x350.jpg', updatedAt: NOW },
  { id: 'bomboane_chisinau_seara', nameRo: 'Bomboane Chișinăul de Seară', nameRu: 'Конфеты Вечерний Кишинёв', nameEn: 'Chișinăul de Seară Chocolates', category: 'sweets', unit: '250 g', brand: 'Bucuria', emoji: '🍬', accent: '#be123c', searchKeywords: 'bomboane bucuria konfeti chisinau dulce', imageUrl: 'https://img1.zakaz.md/db9a836abb0b4e80ae8b00e1f691ca61/1747201021-s350x350.jpg', updatedAt: NOW },
  { id: 'bomboane_meteorit', nameRo: 'Bomboane Meteorit', nameRu: 'Конфеты Метеорит', nameEn: 'Meteorit Candies', category: 'sweets', unit: '300 g', brand: 'Bucuria', emoji: '🍭', accent: '#dc2626', searchKeywords: 'bomboane bucuria meteorit konfeti', imageUrl: 'https://img1.zakaz.md/upload.version_1.0.ef4b08e2dd8ac99e5039e54d1eb20cae.350x350.jpeg', updatedAt: NOW },
  { id: 'napolitane_crema', nameRo: 'Napolitane cu cacao', nameRu: 'Вафли с какао', nameEn: 'Cocoa Wafers', category: 'sweets', unit: '200 g', brand: 'Roshen', emoji: '🧇', accent: '#b45309', searchKeywords: 'napolitane vafli dulciuri', imageUrl: 'https://img1.zakaz.md/86433cdc3457454d948122c3dba221ad/1791281300-s350x350.jpg', updatedAt: NOW },
  { id: 'bomboane_dorin', nameRo: 'Bomboane Dorința', nameRu: 'Конфеты Доринца', nameEn: 'Dorința Assorted Candies', category: 'sweets', unit: '400 g', brand: 'Bucuria', emoji: '🎁', accent: '#9f1239', searchKeywords: 'bomboane bucuria dorinta cadou', imageUrl: 'https://bucuria.md/photos/1/thumb/600_1742220385-Frutic_Mini_label_assorti.webp', updatedAt: NOW },
  { id: 'chips_mic', nameRo: 'Chipsuri pachet mic (Sare)', nameRu: 'Чипсы маленькая пачка (Соль)', nameEn: 'Potato Chips Small Pack', category: 'snacks', unit: '65 g', brand: 'Lays', emoji: '🥔', accent: '#eab308', searchKeywords: 'chips chipsuri lays snacks cipsi', imageUrl: 'https://img1.zakaz.md/0b004d7acfdd42a895fabfe55ee7c8fa/1756116438-s350x350.jpg', updatedAt: NOW },
  { id: 'chips_mare', nameRo: 'Chipsuri pachet mare (Paprika)', nameRu: 'Чипсы большая пачка (Паприка)', nameEn: 'Potato Chips Family Pack', category: 'snacks', unit: '140 g', brand: 'Lays', emoji: '🍟', accent: '#ea580c', searchKeywords: 'chips chipsuri mare family paprika', imageUrl: 'https://img1.zakaz.md/5fd88f3506aa4c19bdc82901c8c39f0d/1756116438-s350x350.jpg', updatedAt: NOW },
  { id: 'seminte_prajite', nameRo: 'Semințe prăjite cu sare', nameRu: 'Семечки жареные соленые', nameEn: 'Roasted Salted Seeds', category: 'snacks', unit: '150 g', brand: 'Mogyi', emoji: '🌻', accent: '#65a30d', searchKeywords: 'seminte semechki snacks', imageUrl: 'https://img1.zakaz.md/2f06f0438e934a49a2db839f857731a4/1768210292-s350x350.jpg', updatedAt: NOW },
  { id: 'biscuiti_sarati', nameRo: 'Biscuiți sărați cracker', nameRu: 'Крекер соленый', nameEn: 'Salted Crackers', category: 'snacks', unit: '180 g', brand: 'Tuc', emoji: '🍪', accent: '#ca8a04', searchKeywords: 'biscuiti cracker snacks', imageUrl: 'https://img1.zakaz.md/3e8ed3368e364cf7a210a640b210b7cf/1747822464-s350x350.jpg', updatedAt: NOW },
  { id: 'apa_om_15', nameRo: 'Apă plată OM', nameRu: 'Вода без газа OM', nameEn: 'OM Still Water', category: 'drinks', unit: '1.5 L', brand: 'OM', emoji: '💧', accent: '#0ea5e9', searchKeywords: 'apa water voda om bauturi', imageUrl: 'https://img1.zakaz.md/9ac5debbfef04df385cf5215353d941d/1780227101-s350x350.jpg', updatedAt: NOW },
  { id: 'suc_natural_mere', nameRo: 'Suc de mere 100%', nameRu: 'Яблочный сок 100%', nameEn: '100% Apple Juice', category: 'drinks', unit: '1 L', brand: 'Naturalis', emoji: '🧃', accent: '#16a34a', searchKeywords: 'suc sok juice naturalis', imageUrl: 'https://img1.zakaz.md/e19fb0620834446faf722b423b04fa7a/1789019265-s350x350.jpg', updatedAt: NOW },
  { id: 'cafea_jacobs_250', nameRo: 'Cafea măcinată Jacobs', nameRu: 'Кофе молотый Jacobs', nameEn: 'Jacobs Ground Coffee', category: 'drinks', unit: '250 g', brand: 'Jacobs', emoji: '☕', accent: '#78350f', searchKeywords: 'cafea kofe coffee jacobs', imageUrl: 'https://img1.zakaz.md/7e2b4893410042d8a63450523b794e4b/1769524005-s350x350.jpg', updatedAt: NOW },
  { id: 'ceai_verde_25', nameRo: 'Ceai verde 25 plicuri', nameRu: 'Чай зеленый 25 пакетиков', nameEn: 'Green Tea 25 Bags', category: 'drinks', unit: '25 plic.', brand: 'Greenfield', emoji: '🍵', accent: '#15803d', searchKeywords: 'ceai chai tea greenfield', imageUrl: 'https://img1.zakaz.md/05fb4df589ca4794b4ee454b43893af0/1731356422-s350x350.jpg', updatedAt: NOW },
  { id: 'coca_cola_2l', nameRo: 'Coca-Cola', nameRu: 'Coca-Cola', nameEn: 'Coca-Cola', category: 'drinks', unit: '2 L', brand: 'Coca-Cola', emoji: '🥤', accent: '#dc2626', searchKeywords: 'cola coca bautura drink', imageUrl: 'https://img1.zakaz.md/1e04530849004351ba40244a3e62c51f/1785749704-s350x350.jpg', updatedAt: NOW },
  { id: 'detergent_ariel_3kg', nameRo: 'Detergent Ariel Color', nameRu: 'Порошок Ariel Color', nameEn: 'Ariel Color Detergent', category: 'household', unit: '3 kg', brand: 'Ariel', emoji: '🧺', accent: '#0284c7', searchKeywords: 'detergent ariel poroshok casa curata spalat', imageUrl: 'https://img1.zakaz.md/a27c295d72d74c0b84b408a7ab356077/1761566764-s350x350.jpg', updatedAt: NOW },
  { id: 'gel_vase_fairy', nameRo: 'Detergent vase Fairy Lămâie', nameRu: 'Средство для посуды Fairy', nameEn: 'Fairy Dishwashing Liquid', category: 'household', unit: '900 ml', brand: 'Fairy', emoji: '🧴', accent: '#10b981', searchKeywords: 'fairy vase detergent posuda casa curata', imageUrl: 'https://img1.zakaz.md/57313063aafb4a6aafb1780302f4d032/1727673485-s350x350.jpg', updatedAt: NOW },
  { id: 'balsam_lenor', nameRo: 'Balsam de rufe Lenor', nameRu: 'Кондиционер Lenor', nameEn: 'Lenor Fabric Softener', category: 'household', unit: '1.8 L', brand: 'Lenor', emoji: '🫧', accent: '#06b6d4', searchKeywords: 'lenor balsam curatenie casa curata', imageUrl: 'https://img1.zakaz.md/4415342c0656499eafc37f236f6c0adc/1766408302-s350x350.jpg', updatedAt: NOW },
  { id: 'hartie_igienica_8', nameRo: 'Hârtie igienică 3 straturi', nameRu: 'Туалетная бумага 3 слоя', nameEn: 'Toilet Paper 3-Ply (8 rolls)', category: 'household', unit: '8 role', brand: 'Zewa', emoji: '🧻', accent: '#64748b', searchKeywords: 'hartie zewa bumaga household', imageUrl: 'https://img1.zakaz.md/upload.version_1.0.5f21e7b212839cabfa43b4d619e5dce7.350x350.jpeg', updatedAt: NOW },
  { id: 'capsule_masina_spalat', nameRo: 'Capsule spălat Persil Eco', nameRu: 'Капсулы для стирки Persil', nameEn: 'Persil Washing Capsules', category: 'household', unit: '28 buc', brand: 'Persil', emoji: '✨', accent: '#0891b2', searchKeywords: 'capsule persil casa curata detergent', imageUrl: 'https://img1.zakaz.md/b6148a58043e4cbe84b7dedf5ecb8abd/1782751841-s350x350.jpg', updatedAt: NOW },
  { id: 'perna_dormit', nameRo: 'Pernă ergonomică 50x70', nameRu: 'Подушка эргономичная 50x70', nameEn: 'Ergonomic Pillow 50x70', category: 'home', unit: '1 buc', brand: 'Wellpur', emoji: '🛏️', accent: '#1e40af', searchKeywords: 'perna jysk prometeu podushka dormit casa', imageUrl: 'https://img1.zakaz.md/8d8a498f449e4bc7a7983ad3bc086295/1784718130-s350x350.jpg', updatedAt: NOW },
  { id: 'prosop_bumbac', nameRo: 'Prosop bumbac 70x140', nameRu: 'Полотенце хлопок 70x140', nameEn: 'Cotton Bath Towel 70x140', category: 'home', unit: '1 buc', brand: 'Kronborg', emoji: '🛁', accent: '#0f766e', searchKeywords: 'prosop jysk briliant polotente baie', imageUrl: 'https://i.simpalsmedia.com/thumbor/500x0/i.simpalsmedia.com/marketplace/products/original/36c166f9e5174e2d68a3df85d5a6a9a5.jpg', updatedAt: NOW },
  { id: 'cutie_depozitare', nameRo: 'Cutie depozitare cu capac 20L', nameRu: 'Контейнер для хранения 20Л', nameEn: 'Storage Box with Lid 20L', category: 'home', unit: '20 L', brand: 'HomePlus', emoji: '📦', accent: '#4f46e5', searchKeywords: 'cutie depozitare prometeu jysk briliant', imageUrl: 'https://img3.zakaz.md/md.1644409331.ad72436478c_2022-02-09_Alena_S/md.1644409331.SNCPSG10.obj.0.1.jpg.oe.jpg.pf.jpg.350nowm.jpg.350x.jpg', updatedAt: NOW },
  { id: 'bec_led_e27', nameRo: 'Bec LED E27 12W Alb Neutru', nameRu: 'Лампа LED E27 12Вт', nameEn: 'LED Bulb E27 12W', category: 'electronics', unit: '1 buc', brand: 'Philips', emoji: '💡', accent: '#eab308', searchKeywords: 'bec led terminal lampa electric', imageUrl: 'https://i.simpalsmedia.com/thumbor/500x0/i.simpalsmedia.com/marketplace/products/original/9a86dc38feab6d15839aea8d0bf4e800.jpg', updatedAt: NOW },
  { id: 'prelungitor_5', nameRo: 'Prelungitor 5 prize cu buton 3m', nameRu: 'Удлинитель 5 розеток 3м', nameEn: 'Power Strip 5 Outlets 3m', category: 'electronics', unit: '3 m', brand: 'Viko', emoji: '🔌', accent: '#334155', searchKeywords: 'prelungitor prize terminal udlinitel', imageUrl: 'https://i.simpalsmedia.com/thumbor/500x0/i.simpalsmedia.com/marketplace/products/original/49d197e66fd256b2c3476d9499b08497.jpg', updatedAt: NOW },
  { id: 'fierbator_electric', nameRo: 'Fierbător electric 1.7L inox', nameRu: 'Электрочайник 1.7Л', nameEn: 'Electric Kettle 1.7L', category: 'electronics', unit: '1 buc', brand: 'Gorenje', emoji: '🫖', accent: '#475569', searchKeywords: 'fierbator ceainic terminal chainik', imageUrl: 'https://i.simpalsmedia.com/thumbor/500x0/i.simpalsmedia.com/marketplace/products/original/d481b9cd591c3353da32422b65fb029a.jpg', updatedAt: NOW },
];

function offer(productId, chainId, city, unitPrice, extra = {}) {
  return {
    id: `${productId}__${chainId}__${city}`,
    productId,
    chainId,
    city,
    unitPrice,
    priceType: extra.priceType || 'approx',
    cardRequired: Boolean(extra.cardRequired),
    cardUnitPrice: extra.cardUnitPrice ?? unitPrice,
    minPromoQty: extra.minPromoQty || 0,
    promoTotalPrice: extra.promoTotalPrice || 0,
    promoLabelRo: extra.promoLabelRo || '',
    promoLabelRu: extra.promoLabelRu || '',
    promoLabelEn: extra.promoLabelEn || '',
    validUntil: extra.validUntil || '',
    source: extra.source || (extra.priceType === 'fixed' ? 'Catalog / Revistă' : 'Preț estimativ'),
    updatedAt: NOW,
  };
}

export const SEED_OFFERS = [
  // Bakery (includes bread example 7.50 lei)
  offer('paine_franzela', 'local', 'all', 7.5, { priceType: 'fixed', source: 'Preț verificat' }),
  offer('paine_franzela', 'linella', 'all', 8.0, { priceType: 'approx' }),
  offer('paine_franzela', 'slavena', 'all', 7.5, { priceType: 'fixed' }),
  offer('paine_franzela', 'kaufland', 'all', 7.2, { priceType: 'approx' }),
  offer('paine_franzela', 'metro', 'all', 7.4, { priceType: 'approx' }),
  offer('paine_franzela', 'victoria', 'balti', 8.5, { priceType: 'approx', source: 'Magazin 24/24' }),
  offer('paine_franzela', 'primul', 'all', 7.8, { priceType: 'approx' }),
  offer('paine_franzela', 'cip', 'all', 7.6, { priceType: 'approx' }),
  offer('paine_franzela', 'nr1', 'chisinau', 8.0, { priceType: 'approx' }),

  offer('covrigi_mac', 'local', 'all', 14.5, { priceType: 'approx' }),
  offer('covrigi_mac', 'linella', 'all', 15.9, { priceType: 'fixed' }),
  offer('covrigi_mac', 'slavena', 'all', 14.0, { priceType: 'approx' }),
  offer('covrigi_mac', 'primul', 'all', 15.0, { priceType: 'approx' }),

  offer('lavash_armenesc', 'local', 'all', 12.0, { priceType: 'approx' }),
  offer('lavash_armenesc', 'linella', 'all', 13.5, { priceType: 'approx' }),
  offer('lavash_armenesc', 'kaufland', 'all', 11.9, { priceType: 'fixed' }),
  offer('lavash_armenesc', 'victoria', 'balti', 14.0, { priceType: 'approx' }),

  // Dairy
  offer('lapte_jlc_25', 'local', 'all', 21.5, { priceType: 'fixed' }),
  offer('lapte_jlc_25', 'linella', 'all', 22.9, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 20.9, promoLabelRo: 'Cu Linella Card', promoLabelRu: 'С картой Linella', promoLabelEn: 'With Linella Card' }),
  offer('lapte_jlc_25', 'slavena', 'all', 21.0, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'kaufland', 'all', 20.5, { priceType: 'fixed' }),
  offer('lapte_jlc_25', 'metro', 'all', 19.9, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'bonus', 'all', 21.8, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'fourchette', 'all', 22.5, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'victoria', 'balti', 24.0, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'cip', 'all', 21.2, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'fidesco', 'chisinau', 22.0, { priceType: 'approx' }),
  offer('lapte_jlc_25', 'velmart', 'chisinau', 20.8, { priceType: 'approx' }),

  offer('smantana_alba_20', 'local', 'all', 28.0, { priceType: 'approx' }),
  offer('smantana_alba_20', 'linella', 'all', 29.5, { priceType: 'fixed' }),
  offer('smantana_alba_20', 'slavena', 'all', 27.5, { priceType: 'approx' }),
  offer('smantana_alba_20', 'kaufland', 'all', 26.9, { priceType: 'fixed' }),
  offer('smantana_alba_20', 'metro', 'all', 25.5, { priceType: 'approx' }),
  offer('smantana_alba_20', 'primul', 'all', 28.2, { priceType: 'approx' }),

  offer('unt_president_82', 'local', 'all', 54.0, { priceType: 'approx' }),
  offer('unt_president_82', 'linella', 'all', 56.9, { priceType: 'fixed' }),
  offer('unt_president_82', 'kaufland', 'all', 52.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 46.9, promoLabelRo: 'Preț cu Kaufland Card', promoLabelRu: 'С картой Kaufland', promoLabelEn: 'With Kaufland Card' }),
  offer('unt_president_82', 'metro', 'all', 49.5, { priceType: 'approx' }),
  offer('unt_president_82', 'slavena', 'all', 53.0, { priceType: 'approx' }),

  offer('oua_gaina_10', 'local', 'all', 31.0, { priceType: 'approx' }),
  offer('oua_gaina_10', 'linella', 'all', 33.5, { priceType: 'approx' }),
  offer('oua_gaina_10', 'slavena', 'all', 30.0, { priceType: 'approx' }),
  offer('oua_gaina_10', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
  offer('oua_gaina_10', 'metro', 'all', 28.5, { priceType: 'approx' }),
  offer('oua_gaina_10', 'victoria', 'balti', 35.0, { priceType: 'approx' }),
  offer('oua_gaina_10', 'cip', 'all', 31.5, { priceType: 'approx' }),

  offer('branza_vaci_5', 'local', 'all', 29.0, { priceType: 'approx' }),
  offer('branza_vaci_5', 'linella', 'all', 31.0, { priceType: 'approx' }),
  offer('branza_vaci_5', 'kaufland', 'all', 28.5, { priceType: 'fixed' }),
  offer('branza_vaci_5', 'bonus', 'all', 29.9, { priceType: 'approx' }),

  // Example: 1 buc = 20 lei, 2 buc = 19 lei total -> AUTO 2 buc in Standard receipt!
  offer('iaurt_grecesc', 'local', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 19.0, promoLabelRo: 'Super promo: 2 buc = 19 lei total!', promoLabelRu: 'Супер акция: 2 шт = 19 лей всего!', promoLabelEn: 'Super deal: 2 pcs = 19 MDL total!', source: 'Catalog Promo' }),
  offer('iaurt_grecesc', 'linella', 'all', 23.0, { priceType: 'approx' }),
  offer('iaurt_grecesc', 'kaufland', 'all', 21.5, { priceType: 'approx' }),
  offer('iaurt_grecesc', 'slavena', 'all', 22.0, { priceType: 'approx' }),

  // Produce
  offer('mere_golden', 'local', 'all', 16.5, { priceType: 'approx' }),
  offer('mere_golden', 'linella', 'all', 17.9, { priceType: 'approx' }),
  offer('mere_golden', 'slavena', 'all', 15.9, { priceType: 'approx' }),
  offer('mere_golden', 'kaufland', 'all', 14.9, { priceType: 'fixed' }),
  offer('mere_golden', 'metro', 'all', 13.5, { priceType: 'approx' }),
  offer('mere_golden', 'cip', 'all', 16.0, { priceType: 'approx' }),

  offer('banane_ecuador', 'local', 'all', 32.0, { priceType: 'approx' }),
  offer('banane_ecuador', 'linella', 'all', 34.0, { priceType: 'fixed' }),
  offer('banane_ecuador', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
  offer('banane_ecuador', 'metro', 'all', 28.5, { priceType: 'approx' }),
  offer('banane_ecuador', 'slavena', 'all', 31.5, { priceType: 'approx' }),
  offer('banane_ecuador', 'victoria', 'balti', 36.0, { priceType: 'approx' }),

  offer('cartofi_albi', 'local', 'all', 11.5, { priceType: 'approx' }),
  offer('cartofi_albi', 'linella', 'all', 12.9, { priceType: 'approx' }),
  offer('cartofi_albi', 'slavena', 'all', 11.0, { priceType: 'approx' }),
  offer('cartofi_albi', 'kaufland', 'all', 10.5, { priceType: 'fixed' }),
  offer('cartofi_albi', 'metro', 'all', 9.9, { priceType: 'approx' }),
  offer('cartofi_albi', 'primul', 'all', 11.8, { priceType: 'approx' }),

  offer('rosii_sera', 'local', 'all', 42.0, { priceType: 'approx' }),
  offer('rosii_sera', 'linella', 'all', 45.0, { priceType: 'approx' }),
  offer('rosii_sera', 'kaufland', 'all', 39.9, { priceType: 'fixed' }),
  offer('rosii_sera', 'slavena', 'all', 41.0, { priceType: 'approx' }),

  offer('ceapa_galbena', 'local', 'all', 12.0, { priceType: 'approx' }),
  offer('ceapa_galbena', 'linella', 'all', 13.0, { priceType: 'approx' }),
  offer('ceapa_galbena', 'kaufland', 'all', 11.0, { priceType: 'fixed' }),
  offer('ceapa_galbena', 'metro', 'all', 9.8, { priceType: 'approx' }),

  // Meat
  offer('fileu_pui', 'local', 'all', 88.0, { priceType: 'approx' }),
  offer('fileu_pui', 'linella', 'all', 92.0, { priceType: 'fixed' }),
  offer('fileu_pui', 'slavena', 'all', 86.0, { priceType: 'approx' }),
  offer('fileu_pui', 'kaufland', 'all', 84.9, { priceType: 'fixed' }),
  offer('fileu_pui', 'metro', 'all', 81.0, { priceType: 'approx' }),
  offer('fileu_pui', 'nr1', 'chisinau', 89.0, { priceType: 'approx' }),

  offer('salam_doctor', 'local', 'all', 62.0, { priceType: 'approx' }),
  offer('salam_doctor', 'linella', 'all', 64.9, { priceType: 'fixed' }),
  offer('salam_doctor', 'slavena', 'all', 59.9, { priceType: 'approx' }),
  offer('salam_doctor', 'bonus', 'all', 61.5, { priceType: 'approx' }),

  offer('crenvursti_pui', 'local', 'all', 54.0, { priceType: 'approx' }),
  offer('crenvursti_pui', 'linella', 'all', 56.5, { priceType: 'approx' }),
  offer('crenvursti_pui', 'kaufland', 'all', 51.9, { priceType: 'fixed' }),
  offer('crenvursti_pui', 'primul', 'all', 53.0, { priceType: 'approx' }),

  // Pantry
  offer('ulei_floarea', 'local', 'all', 34.0, { priceType: 'approx' }),
  offer('ulei_floarea', 'linella', 'all', 36.5, { priceType: 'fixed' }),
  offer('ulei_floarea', 'slavena', 'all', 33.0, { priceType: 'approx' }),
  offer('ulei_floarea', 'kaufland', 'all', 32.5, { priceType: 'fixed' }),
  offer('ulei_floarea', 'metro', 'all', 30.9, { priceType: 'approx' }),
  offer('ulei_floarea', 'victoria', 'balti', 39.0, { priceType: 'approx' }),
  offer('ulei_floarea', 'velmart', 'chisinau', 32.9, { priceType: 'approx' }),

  offer('zahar_alb', 'local', 'all', 22.0, { priceType: 'fixed' }),
  offer('zahar_alb', 'linella', 'all', 23.0, { priceType: 'approx' }),
  offer('zahar_alb', 'slavena', 'all', 21.5, { priceType: 'approx' }),
  offer('zahar_alb', 'kaufland', 'all', 21.0, { priceType: 'fixed' }),
  offer('zahar_alb', 'metro', 'all', 20.2, { priceType: 'approx' }),
  offer('zahar_alb', 'cip', 'all', 22.5, { priceType: 'approx' }),

  offer('faina_grau', 'local', 'all', 28.0, { priceType: 'approx' }),
  offer('faina_grau', 'linella', 'all', 29.5, { priceType: 'approx' }),
  offer('faina_grau', 'slavena', 'all', 27.0, { priceType: 'approx' }),
  offer('faina_grau', 'kaufland', 'all', 26.5, { priceType: 'fixed' }),
  offer('faina_grau', 'metro', 'all', 25.0, { priceType: 'approx' }),

  offer('orez_rotund', 'local', 'all', 30.0, { priceType: 'approx' }),
  offer('orez_rotund', 'linella', 'all', 32.5, { priceType: 'approx' }),
  offer('orez_rotund', 'kaufland', 'all', 29.0, { priceType: 'fixed' }),
  offer('orez_rotund', 'metro', 'all', 27.5, { priceType: 'approx' }),

  offer('paste_spaghetti', 'local', 'all', 32.0, { priceType: 'approx', minPromoQty: 2, promoTotalPrice: 54.4, promoLabelRo: 'La 2 buc: al 2-lea -30%', promoLabelRu: '2 шт: вторая -30%', promoLabelEn: 'Buy 2: 2nd -30%' }),
  offer('paste_spaghetti', 'linella', 'all', 33.9, { priceType: 'fixed' }),
  offer('paste_spaghetti', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
  offer('paste_spaghetti', 'metro', 'all', 27.0, { priceType: 'approx' }),

  offer('hrisca_mold', 'local', 'all', 26.0, { priceType: 'approx' }),
  offer('hrisca_mold', 'slavena', 'all', 24.5, { priceType: 'approx' }),
  offer('hrisca_mold', 'linella', 'all', 27.5, { priceType: 'approx' }),
  offer('hrisca_mold', 'metro', 'all', 23.0, { priceType: 'approx' }),

  // Sweets (User's exact Milka & Bucuria examples!)
  offer('milka_100', 'local', 'all', 18.0, { priceType: 'fixed', source: 'Revistă Local' }),
  offer('milka_100', 'kaufland', 'all', 35.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 35.0, promoLabelRo: '1+1 GRATIS (ia 2 buc de pe raft!)', promoLabelRu: '1+1 БЕСПЛАТНО (бери 2 шт!)', promoLabelEn: '1+1 FREE (take 2 pcs!)', source: 'Revistă Kaufland' }),
  offer('milka_100', 'linella', 'all', 24.5, { priceType: 'fixed' }),
  offer('milka_100', 'slavena', 'all', 22.9, { priceType: 'approx' }),
  offer('milka_100', 'metro', 'all', 21.5, { priceType: 'approx' }),
  offer('milka_100', 'victoria', 'balti', 27.0, { priceType: 'approx' }),

  offer('bomboane_chisinau_seara', 'bucuria', 'all', 84.0, { priceType: 'fixed', source: 'Magazin Bucuria' }),
  offer('bomboane_chisinau_seara', 'linella', 'all', 92.0, { priceType: 'approx' }),
  offer('bomboane_chisinau_seara', 'kaufland', 'all', 89.0, { priceType: 'approx' }),

  offer('bomboane_meteorit', 'bucuria', 'all', 72.0, { priceType: 'fixed', source: 'Magazin Bucuria' }),
  offer('bomboane_meteorit', 'local', 'all', 79.0, { priceType: 'approx' }),

  // Exclusively at Bucuria (forces multi-store route when in basket!)
  offer('bomboane_dorin', 'bucuria', 'all', 118.0, { priceType: 'fixed', source: 'Exclusiv Bucuria' }),

  // Example: 1 buc = 20 lei, 2 buc = 20 lei (1+1 same store, tie -> AUTO 2 buc in Standard receipt!)
  offer('napolitane_crema', 'slavena', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 20.0, promoLabelRo: '1+1 gratis (2 buc = 20 lei)', promoLabelRu: '1+1 бесплатно (2 шт = 20 лей)', promoLabelEn: '1+1 free (2 pcs = 20 MDL)', source: 'Revistă Slavena' }),
  offer('napolitane_crema', 'local', 'all', 21.5, { priceType: 'approx' }),
  offer('napolitane_crema', 'linella', 'all', 22.0, { priceType: 'approx' }),

  // Snacks (User's exact Chips small & large examples!)
  offer('chips_mic', 'local', 'all', 8.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 8.9, promoLabelRo: 'La 2 pachete: 4.45 lei/buc', promoLabelRu: 'От 2 пачек: 4.45 лей/шт', promoLabelEn: 'Buy 2: 4.45 MDL/pack', source: 'Revistă Promo' }),
  offer('chips_mic', 'linella', 'all', 9.0, { priceType: 'approx' }),
  offer('chips_mic', 'slavena', 'all', 8.5, { priceType: 'approx' }),
  offer('chips_mic', 'kaufland', 'all', 8.2, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 8.9, promoLabelRo: 'La 2 pachete: 4.45 lei/buc', promoLabelRu: 'От 2 пачек: 4.45 лей/шт', promoLabelEn: 'Buy 2: 4.45 MDL/pack' }),
  offer('chips_mic', 'victoria', 'balti', 10.5, { priceType: 'approx' }),

  offer('chips_mare', 'local', 'all', 22.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 32.0, promoLabelRo: 'La 2 pachete: 16.00 lei/buc', promoLabelRu: 'От 2 пачек: 16.00 лей/шт', promoLabelEn: 'Buy 2: 16.00 MDL/pack', source: 'Revistă Promo' }),
  offer('chips_mare', 'linella', 'all', 24.0, { priceType: 'fixed' }),
  offer('chips_mare', 'slavena', 'all', 22.5, { priceType: 'approx' }),
  offer('chips_mare', 'kaufland', 'all', 21.9, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 32.0, promoLabelRo: 'La 2 pachete: 16.00 lei/buc', promoLabelRu: 'От 2 пачек: 16.00 лей/шт', promoLabelEn: 'Buy 2: 16.00 MDL/pack' }),
  offer('chips_mare', 'metro', 'all', 20.5, { priceType: 'approx' }),

  // Example: 1 buc = 20 lei, 2nd -15% -> 37 lei total -> goes to Recommended!
  offer('seminte_prajite', 'local', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 37.0, promoLabelRo: 'Al 2-lea pachet -15% (18.50/buc)', promoLabelRu: 'Вторая пачка -15% (18.50/шт)', promoLabelEn: '2nd pack -15% (18.50/pc)' }),
  offer('seminte_prajite', 'linella', 'all', 21.0, { priceType: 'approx' }),
  offer('seminte_prajite', 'slavena', 'all', 20.5, { priceType: 'approx' }),

  offer('biscuiti_sarati', 'local', 'all', 16.0, { priceType: 'approx' }),
  offer('biscuiti_sarati', 'kaufland', 'all', 14.9, { priceType: 'fixed' }),
  offer('biscuiti_sarati', 'linella', 'all', 17.0, { priceType: 'approx' }),

  // Drinks
  offer('apa_om_15', 'local', 'all', 11.5, { priceType: 'fixed' }),
  offer('apa_om_15', 'linella', 'all', 12.0, { priceType: 'approx' }),
  offer('apa_om_15', 'slavena', 'all', 11.0, { priceType: 'approx' }),
  offer('apa_om_15', 'kaufland', 'all', 10.9, { priceType: 'fixed' }),
  offer('apa_om_15', 'metro', 'all', 9.8, { priceType: 'approx', minPromoQty: 6, promoTotalPrice: 54.0, promoLabelRo: 'Bax 6 buc: 9.00 lei/buc', promoLabelRu: 'Упаковка 6 шт: 9.00 лей/шт', promoLabelEn: '6-pack: 9.00 MDL/pc' }),
  offer('apa_om_15', 'victoria', 'balti', 13.5, { priceType: 'approx' }),

  offer('suc_natural_mere', 'local', 'all', 24.0, { priceType: 'approx' }),
  offer('suc_natural_mere', 'linella', 'all', 26.0, { priceType: 'fixed' }),
  offer('suc_natural_mere', 'slavena', 'all', 23.5, { priceType: 'approx' }),
  offer('suc_natural_mere', 'kaufland', 'all', 22.9, { priceType: 'fixed' }),

  offer('cafea_jacobs_250', 'local', 'all', 96.0, { priceType: 'approx' }),
  offer('cafea_jacobs_250', 'linella', 'all', 102.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 89.9, promoLabelRo: 'Cu Linella Card', promoLabelRu: 'С картой Linella', promoLabelEn: 'With Linella Card' }),
  offer('cafea_jacobs_250', 'kaufland', 'all', 94.0, { priceType: 'fixed' }),
  offer('cafea_jacobs_250', 'metro', 'all', 88.0, { priceType: 'approx' }),
  offer('cafea_jacobs_250', 'slavena', 'all', 95.0, { priceType: 'approx' }),

  offer('ceai_verde_25', 'local', 'all', 34.0, { priceType: 'approx' }),
  offer('ceai_verde_25', 'linella', 'all', 36.0, { priceType: 'approx' }),
  offer('ceai_verde_25', 'kaufland', 'all', 32.5, { priceType: 'fixed' }),

  offer('coca_cola_2l', 'local', 'all', 26.0, { priceType: 'approx' }),
  offer('coca_cola_2l', 'linella', 'all', 27.5, { priceType: 'fixed' }),
  offer('coca_cola_2l', 'kaufland', 'all', 25.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 44.0, promoLabelRo: 'La 2 sticle: 22.00 lei/buc', promoLabelRu: 'От 2 бут: 22.00 лей/шт', promoLabelEn: 'Buy 2: 22.00 MDL/pc' }),
  offer('coca_cola_2l', 'victoria', 'balti', 31.0, { priceType: 'approx' }),

  // Household / Cleaning (Casa Curată specialty)
  offer('detergent_ariel_3kg', 'casa_curata', 'all', 198.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 179.0, promoLabelRo: 'Cu card Casa Curată', promoLabelRu: 'С картой Casa Curată', promoLabelEn: 'With Casa Curată Card', source: 'Catalog Casa Curată' }),
  offer('detergent_ariel_3kg', 'kaufland', 'all', 209.0, { priceType: 'fixed' }),
  offer('detergent_ariel_3kg', 'linella', 'all', 224.0, { priceType: 'approx' }),
  offer('detergent_ariel_3kg', 'metro', 'all', 195.0, { priceType: 'approx' }),

  offer('gel_vase_fairy', 'casa_curata', 'all', 44.0, { priceType: 'fixed', source: 'Catalog Casa Curată' }),
  offer('gel_vase_fairy', 'local', 'all', 49.0, { priceType: 'approx' }),
  offer('gel_vase_fairy', 'linella', 'all', 51.0, { priceType: 'approx' }),
  offer('gel_vase_fairy', 'slavena', 'all', 47.0, { priceType: 'approx' }),

  offer('balsam_lenor', 'casa_curata', 'all', 79.0, { priceType: 'fixed', source: 'Catalog Casa Curată' }),
  offer('balsam_lenor', 'kaufland', 'all', 84.0, { priceType: 'approx' }),

  offer('hartie_igienica_8', 'casa_curata', 'all', 62.0, { priceType: 'fixed' }),
  offer('hartie_igienica_8', 'local', 'all', 68.0, { priceType: 'approx' }),
  offer('hartie_igienica_8', 'linella', 'all', 72.0, { priceType: 'approx' }),
  offer('hartie_igienica_8', 'slavena', 'all', 66.0, { priceType: 'approx' }),

  // Exclusively at Casa Curată (forces multi-store route when in basket!)
  offer('capsule_masina_spalat', 'casa_curata', 'all', 165.0, { priceType: 'fixed', source: 'Exclusiv Casa Curată' }),

  // Home & Living (JYSK, Prometeu, Briliant)
  offer('perna_dormit', 'jysk', 'all', 249.0, { priceType: 'fixed', source: 'Catalog JYSK' }),
  offer('perna_dormit', 'prometeu', 'all', 265.0, { priceType: 'approx' }),
  offer('perna_dormit', 'briliant', 'all', 255.0, { priceType: 'approx' }),

  offer('prosop_bumbac', 'jysk', 'all', 149.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 240.0, promoLabelRo: 'La 2 prosoape: 120 lei/buc', promoLabelRu: '2 полотенца: 120 лей/шт', promoLabelEn: 'Buy 2: 120 MDL/pc' }),
  offer('prosop_bumbac', 'briliant', 'all', 155.0, { priceType: 'approx' }),
  offer('prosop_bumbac', 'prometeu', 'all', 162.0, { priceType: 'approx' }),

  offer('cutie_depozitare', 'prometeu', 'all', 115.0, { priceType: 'approx' }),
  offer('cutie_depozitare', 'jysk', 'all', 129.0, { priceType: 'fixed' }),
  offer('cutie_depozitare', 'briliant', 'all', 122.0, { priceType: 'approx' }),

  // Electronics (Terminal)
  offer('bec_led_e27', 'terminal', 'all', 38.0, { priceType: 'fixed', source: 'Magazin Terminal' }),
  offer('bec_led_e27', 'prometeu', 'all', 42.0, { priceType: 'approx' }),

  offer('prelungitor_5', 'terminal', 'all', 145.0, { priceType: 'approx', source: 'Magazin Terminal' }),
  offer('prelungitor_5', 'prometeu', 'all', 159.0, { priceType: 'approx' }),

  offer('fierbator_electric', 'terminal', 'all', 449.0, { priceType: 'approx', source: 'Magazin Terminal' }),
];
