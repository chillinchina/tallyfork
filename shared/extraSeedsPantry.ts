// Seed names for the expanded ingredient catalog: pantry staples (pasta, grains,
// legumes, spices, oils, sauces, baking). Common market names, not brands.

/** Pasta shapes. Each shape gets six versions: classic, whole-wheat, gluten-free, chickpea, red lentil and brown rice. */
export const PASTA_SHAPES: string[] = [
  'Acini di pepe', 'Anellini', 'Bucatini', 'Campanelle', 'Cannelloni',
  'Capellini', 'Casarecce', 'Cavatappi', 'Cavatelli', 'Conchiglie',
  'Corzetti', 'Creste di gallo', 'Ditalini', 'Ditaloni', 'Elicoidali',
  'Fagiolini', 'Farfalle', 'Fettuccine', 'Fideo', 'Fileja',
  'Fregola', 'Fusilli', 'Fusilli bucati', 'Garganelli', 'Gemelli',
  'Gigli', 'Gnocchetti sardi', 'Gramigna', 'Lasagna sheets', 'Lasagnette',
  'Linguine', 'Linguine fini', 'Lumache', 'Maccheroni', 'Mafaldine',
  'Malloreddus', 'Maltagliati', 'Manicotti', 'Marille', 'Mezze maniche',
  'Mezzi rigatoni', 'Orecchiette', 'Paccheri', 'Pansotti', 'Pappardelle',
  'Passatelli', 'Penne lisce', 'Penne rigate', 'Pennette', 'Pici',
  'Rigatoni', 'Risoni', 'Rotelle', 'Rotini', 'Ruote',
  'Sagnarelli', 'Scialatielli', 'Sedani', 'Spaghettini', 'Spaghettoni',
  'Stelline', 'Stivaletti', 'Strascinati', 'Tagliatelle', 'Tagliolini',
  'Trenette', 'Trofie', 'Tubetti', 'Vermicelli', 'Ziti rigati',
  'Ziti tagliati', 'Capelli d\'angelo', 'Angel hair', 'Mafalde', 'Anelli',
];

/** Noodles from East and Southeast Asia. */
export const NOODLE_NAMES: string[] = [
  'Ramen noodles', 'Instant ramen noodles', 'Fresh ramen noodles', 'Udon noodles', 'Dried udon noodles',
  'Soba noodles', '100% buckwheat soba noodles', 'Rice noodles', 'Flat rice noodles', 'Rice vermicelli',
  'Glass noodles', 'Sweet potato noodles', 'Kelp noodles', 'Shirataki noodles', 'Egg noodles',
  'Wide egg noodles', 'Fine egg noodles', 'Lo mein noodles', 'Chow mein noodles', 'Crispy chow mein noodles',
  'Wonton noodles', 'Instant rice noodles', 'Ho fun noodles', 'Banh pho noodles', 'Pad thai noodles',
  'Somen noodles', 'Somyeon noodles', 'Kalguksu noodles', 'Knife-cut noodles', 'Hand-pulled noodles',
  'Yi mein noodles', 'Misua noodles', 'Cellophane noodles', 'Lai fun noodles', 'Okinawa soba noodles',
];

/** Filled pastas and gnocchi. */
export const FILLED_PASTA_NAMES: string[] = [
  'Cheese ravioli', 'Spinach ricotta ravioli', 'Beef ravioli', 'Mushroom ravioli', 'Butternut squash ravioli',
  'Lobster ravioli', 'Chicken herb ravioli', 'Four cheese ravioli', 'Cheese tortellini', 'Prosciutto tortellini',
  'Spinach tortellini', 'Tortelloni', 'Agnolotti', 'Cappelletti', 'Mezzelune',
  'Potato gnocchi', 'Sweet potato gnocchi', 'Cauliflower gnocchi', 'Gluten-free gnocchi', 'Whole wheat gnocchi',
  'Spinach gnocchi', 'Ricotta gnocchi', 'Semolina gnocchi',
];

/** Rice and grains. Each gets a plain and an organic version. */
export const GRAIN_NAMES: string[] = [
  'Basmati rice', 'Jasmine rice', 'Arborio rice', 'Carnaroli rice', 'Vialone nano rice',
  'Sushi rice', 'Sticky rice', 'Glutinous rice', 'Short-grain rice', 'Medium-grain rice',
  'Extra-long-grain rice', 'Brown basmati rice', 'Brown jasmine rice', 'Brown short-grain rice', 'Brown long-grain rice',
  'Red cargo rice', 'Black forbidden rice', 'Wild rice', 'Wild rice blend', 'Sprouted brown rice',
  'Converted rice', 'Parboiled rice', 'Instant rice', 'Quick-cooking brown rice', 'Paella rice',
  'Bomba rice', 'Calasparra rice', 'Red rice', 'Himalayan red rice', 'Purple rice',
  'Chinese black rice', 'Thai black sticky rice', 'White quinoa', 'Red quinoa', 'Black quinoa',
  'Tri-color quinoa', 'Quinoa flakes', 'Pearled farro', 'Whole farro', 'Farro piccolo',
  'Wheat berries', 'Spelt berries', 'Kamut', 'Einkorn', 'Freekeh',
  'Fine bulgur', 'Medium bulgur', 'Coarse bulgur', 'Buckwheat groats', 'Kasha',
  'Hulled millet', 'Pearl millet', 'Sorghum', 'Amaranth', 'Teff',
  'Fonio', 'Hulled barley', 'Quick-cooking barley', 'Barley grits', 'Polenta',
  'Hominy grits', 'Steel-cut oats', 'Rolled oats', 'Quick oats', 'Instant oats',
  'Oat groats', 'Wheat germ', 'Wheat bran', 'Oat bran', 'Rye berries',
  'Triticale', 'Job\'s tears', 'Poha', 'Puffed rice', 'Puffed millet',
];

/** Beans and pulses by type. Each gets dried, organic, canned and no-salt-added canned versions. */
export const LEGUME_TYPES: string[] = [
  'pinto beans', 'dark red kidney beans', 'light red kidney beans', 'navy beans', 'great northern beans',
  'cannellini beans', 'lima beans', 'baby lima beans', 'butter beans', 'fava beans',
  'cranberry beans', 'black-eyed peas', 'pigeon peas', 'adzuki beans', 'mung beans',
  'urad dal', 'moong dal', 'chana dal', 'toor dal', 'masoor dal',
  'red lentils', 'green lentils', 'French green lentils', 'beluga lentils', 'yellow lentils',
  'split green peas', 'split yellow peas', 'whole yellow peas', 'whole green peas',
];

/** Lentils and split peas sold dried (no canned version). */
export const DRIED_LEGUME_TYPES: string[] = [
  'red lentils', 'green lentils', 'French green lentils', 'beluga lentils', 'yellow lentils',
  'brown lentils', 'split green peas', 'split yellow peas', 'whole yellow peas', 'whole green peas',
  'white peas', 'black gram', 'horse gram', 'moth beans', 'bambara nuts',
];

/** Spices sold ground. Each becomes "Ground <spice>" with an organic version. */
export const GROUND_SPICES: string[] = [
  'cumin', 'coriander', 'cinnamon', 'turmeric', 'ginger', 'garlic', 'onion', 'nutmeg', 'clove', 'allspice',
  'white pepper', 'black pepper', 'cayenne pepper', 'mustard', 'celery seed', 'caraway', 'cardamom', 'fennel seed',
  'fenugreek', 'bay leaf', 'oregano', 'basil', 'thyme', 'rosemary', 'sage', 'marjoram', 'savory', 'tarragon',
  'parsley', 'dill', 'chili', 'ancho chili', 'chipotle chili', 'cilantro', 'sumac', 'star anise', 'mace', 'juniper berry',
  'szechuan pepper', 'long pepper', 'grains of paradise',
];

/** Whole spices: seeds, berries, pods, sticks and leaves. */
export const WHOLE_SPICES: string[] = [
  'Allspice berries', 'Anise seeds', 'Annatto seeds', 'Black peppercorns', 'White peppercorns',
  'Pink peppercorns', 'Green peppercorns', 'Caraway seeds', 'Cardamom pods', 'Black cardamom pods',
  'Celery seeds', 'Cloves', 'Coriander seeds', 'Cumin seeds', 'Dill seeds',
  'Fennel seeds', 'Fenugreek seeds', 'Brown mustard seeds', 'Yellow mustard seeds', 'Nigella seeds',
  'Poppy seeds', 'Star anise', 'Szechuan peppercorns', 'Juniper berries', 'Bay leaves',
  'Curry leaves', 'Makrut lime leaves', 'Dried limes', 'Cassia bark', 'Cinnamon sticks',
  'Vanilla beans', 'Tonka beans', 'Mace blades', 'Saffron threads', 'Whole nutmeg',
  'Long pepper', 'Cubeb pepper', 'Sumac berries', 'Dried hibiscus flowers', 'Dried rose buds',
  'Dried orange peel', 'Dried lemon peel', 'Dried ginger slices', 'Dried galangal slices', 'Dried turmeric slices',
];

/** Flakes, powders and dried chiles. Every item gets a plain and an organic version. */
export const SPICE_EXTRA_NAMES: string[] = [
  'Crushed red pepper', 'Red pepper flakes', 'Crushed Aleppo pepper', 'Aleppo pepper flakes', 'Urfa biber',
  'Gochugaru', 'Korean chili flakes', 'Ancho chili flakes', 'Chipotle flakes', 'Smoked paprika',
  'Sweet paprika', 'Hot paprika', 'Hungarian paprika', 'Spanish paprika', 'Pimenton de la Vera',
  'Cayenne pepper', 'Hot chili powder', 'Mild chili powder', 'Chipotle chili powder', 'Ancho chili powder',
  'Garlic powder', 'Onion powder', 'Granulated garlic', 'Granulated onion', 'Garlic granules',
  'Onion granules', 'Toasted onion flakes', 'Dried minced onion', 'Dried minced garlic', 'Dried chives',
  'Dried parsley flakes', 'Dried dill weed', 'Dried cilantro', 'Dried mint', 'Amchur powder',
  'Ancho chiles', 'Guajillo chiles', 'Pasilla chiles', 'Chipotle morita chiles', 'Chipotle meco chiles',
  'Arbol chiles', 'Cascabel chiles', 'Mulato chiles', 'Negro chiles', 'Pequin chiles',
  'California chiles', 'New Mexico chiles', 'Puya chiles', 'Costeno chiles',
];

/** Spice blends, rubs and seasoning mixes. Every item gets a plain and an organic version. */
export const SPICE_BLENDS: string[] = [
  'Adobo seasoning', 'All-purpose seasoning', 'Apple pie spice', 'Baharat', 'Barbecue rub',
  'BBQ seasoning', 'Berbere', 'Blackening seasoning', 'Buffalo seasoning', 'Cajun seasoning',
  'Caribbean jerk seasoning', 'Chaat masala', 'Chicken seasoning', 'Chili lime seasoning', 'Chili seasoning',
  'Chinese five-spice', 'Chipotle seasoning', 'Citrus pepper seasoning', 'Creole seasoning', 'Cuban seasoning',
  'Curry seasoning', 'Dukkah', 'Everything bagel seasoning', 'Fajita seasoning', 'Fines herbes',
  'Fish seasoning', 'French herb seasoning', 'Garam masala', 'Garlic bread seasoning', 'Garlic herb seasoning',
  'Greek seasoning', 'Grill seasoning', 'Harissa spice blend', 'Herbes de Provence', 'Herb seasoning',
  'Italian seasoning', 'Jamaican jerk seasoning', 'Kebab seasoning', 'Khmeli suneli', 'Lemon pepper seasoning',
  'Lemon herb seasoning', 'Mediterranean seasoning', 'Mexican seasoning', 'Middle Eastern seasoning', 'Montreal-style steak seasoning',
  'Moroccan seasoning', 'Mushroom seasoning', 'Onion soup mix', 'Paella seasoning', 'Panch phoron',
  'Poultry seasoning', 'Pumpkin pie spice', 'Ras el hanout', 'Roasting seasoning', 'Salad seasoning',
  'Salmon seasoning', 'Sambar powder', 'Seafood seasoning', 'Shawarma seasoning', 'Shichimi togarashi',
  'Soup seasoning', 'Steak seasoning', 'Tandoori masala', 'Thai seasoning', 'Tikka masala seasoning',
  'Umami seasoning', 'Vegetable seasoning', 'Za\'atar', 'Achiote seasoning', 'Chili con carne seasoning',
  'Carne asada seasoning', 'Pollo asado seasoning', 'Blackened fish seasoning', 'Crab boil seasoning', 'Pickling spice',
  'Mulling spice', 'Chai spice blend', 'Gingerbread spice', 'Speculoos spice', 'American BBQ rub',
  'Kansas City rub', 'Memphis rub', 'Carolina rub', 'Texas rub', 'Coffee rub',
  'Cocoa chili rub', 'Espresso rub', 'Brown sugar rub', 'Applewood rub', 'Mesquite rub',
  'Hickory rub', 'Chipotle rub', 'Smoked paprika rub', 'Garlic pepper blend', 'Seasoned salt',
  'Celery salt', 'Garlic salt', 'Onion salt', 'Herb salt', 'Truffle salt',
  'Smoked salt', 'Spicy salt', 'Citrus salt', 'Pepper blend', 'Rainbow peppercorns',
];

/** Olive oil by origin. Each origin gets a classic and an extra-virgin bottle. */
export const OLIVE_OIL_ORIGINS: string[] = [
  'Greek', 'Italian', 'Spanish', 'Californian', 'Kalamata', 'Sicilian', 'Tuscan', 'Andalusian',
  'Portuguese', 'Moroccan', 'Tunisian', 'Turkish', 'Israeli', 'Chilean', 'Australian', 'South African',
  'Cretan', 'Peloponnesian', 'Umbrian', 'Puglian',
];

/** Other oils and infused oils. Every item gets a plain and an organic version. */
export const OTHER_OILS: string[] = [
  'Avocado oil', 'Cold-pressed avocado oil', 'Canola oil', 'Vegetable oil', 'Sunflower oil',
  'High-oleic sunflower oil', 'Safflower oil', 'Corn oil', 'Soybean oil', 'Peanut oil',
  'Roasted peanut oil', 'Sesame oil', 'Toasted sesame oil', 'Dark sesame oil', 'Light sesame oil',
  'Coconut oil', 'Virgin coconut oil', 'Refined coconut oil', 'MCT oil', 'Grapeseed oil',
  'Walnut oil', 'Almond oil', 'Hazelnut oil', 'Pistachio oil', 'Pumpkin seed oil',
  'Flaxseed oil', 'Hemp seed oil', 'Mustard oil', 'Rice bran oil', 'Garlic-infused olive oil',
  'Basil-infused olive oil', 'Rosemary-infused olive oil', 'Lemon-infused olive oil', 'Chili-infused olive oil', 'Truffle-infused olive oil',
  'Tuscan herb olive oil', 'Chili oil', 'Sichuan chili oil', 'Chili crisp', 'Garlic chili oil',
];

/** Vinegars. Every item gets a plain and an organic version. */
export const VINEGAR_NAMES: string[] = [
  'Apple cider vinegar', 'White vinegar', 'Distilled white vinegar', 'White wine vinegar', 'Red wine vinegar',
  'Champagne vinegar', 'Balsamic vinegar', 'Aged balsamic vinegar', 'White balsamic vinegar', 'Balsamic glaze',
  'Rice vinegar', 'Seasoned rice vinegar', 'Brown rice vinegar', 'Black vinegar', 'Malt vinegar',
  'Sherry vinegar', 'Cider vinegar', 'Raspberry vinegar', 'Tarragon vinegar', 'Herb vinegar',
  'Apple cider vinegar with the mother', 'Date vinegar', 'Coconut vinegar', 'Cane vinegar',
];

/** Salad dressings and vinaigrettes. */
export const DRESSING_NAMES: string[] = [
  'Ranch dressing', 'Buttermilk ranch dressing', 'Light ranch dressing', 'Italian dressing', 'Zesty Italian dressing',
  'Creamy Italian dressing', 'Caesar dressing', 'Greek vinaigrette', 'Balsamic vinaigrette', 'Raspberry vinaigrette',
  'Honey mustard dressing', 'Dijon vinaigrette', 'Blue cheese dressing', 'Thousand island dressing', 'French dressing',
  'Catalina dressing', 'Oil and vinegar dressing', 'Sesame ginger dressing', 'Asian sesame dressing', 'Miso dressing',
  'Tahini dressing', 'Green goddess dressing', 'Avocado cilantro dressing', 'Lime cilantro dressing', 'Chipotle ranch dressing',
  'Southwest ranch dressing', 'Yogurt ranch dressing', 'Poppy seed dressing', 'Coleslaw dressing', 'Russian dressing',
  'Creamy French dressing', 'Bacon ranch dressing', 'Parmesan peppercorn dressing', 'Sweet onion dressing', 'Honey balsamic dressing',
  'Fig balsamic dressing', 'Lemon herb dressing', 'Tuscan herb dressing', 'Pesto dressing', 'Sun-dried tomato dressing',
];

/** Pasta sauces, pestos and pizza sauces. Every item gets a plain and an organic version. */
export const PASTA_SAUCES: string[] = [
  'Tomato basil sauce', 'Arrabbiata sauce', 'Puttanesca sauce', 'Amatriciana sauce', 'Vodka sauce',
  'Alfredo sauce', 'Garlic Alfredo sauce', 'Pesto sauce', 'Basil pesto', 'Sun-dried tomato pesto',
  'Red pepper pesto', 'Olive tapenade', 'Mushroom sauce', 'Meat sauce', 'Bolognese sauce',
  'Vodka cream sauce', 'Fra diavolo sauce', 'Cacio e pepe sauce', 'Four cheese sauce', 'Tomato cream sauce',
  'Spicy tomato sauce', 'Roasted garlic sauce', 'Truffle cream sauce', 'Carbonara sauce', 'Marinara with basil',
  'Pizza sauce', 'Garlic pizza sauce', 'Herb pizza sauce', 'Chunky tomato sauce', 'Rustic tomato sauce',
  'San Marzano tomato sauce', 'Cherry tomato sauce', 'Roasted red pepper sauce', 'Butternut squash pasta sauce', 'Pumpkin pasta sauce',
];

/** Asian sauces, pastes and cooking wines. */
export const ASIAN_SAUCES: string[] = [
  'Light soy sauce', 'Dark soy sauce', 'Low-sodium soy sauce', 'Organic soy sauce', 'Tamari',
  'Gluten-free tamari', 'Coconut aminos', 'Mushroom soy sauce', 'Sweet soy sauce', 'Kecap manis',
  'Ponzu sauce', 'Yuzu ponzu', 'Oyster sauce', 'Hoisin sauce', 'Plum sauce',
  'Duck sauce', 'Sweet and sour sauce', 'Teriyaki sauce', 'Yakiniku sauce', 'Tonkatsu sauce',
  'Worcestershire sauce', 'Fish sauce', 'Shrimp paste', 'Belacan', 'White miso',
  'Yellow miso', 'Red miso', 'Awase miso', 'Hatcho miso', 'Shiro miso',
  'Gochujang', 'Doenjang', 'Ssamjang', 'Black bean paste', 'Chili bean paste',
  'Yellow soybean paste', 'Sweet bean sauce', 'Sesame paste', 'Mirin', 'Rice wine',
  'Shaoxing wine', 'Cooking sake', 'Banana ketchup', 'Satay sauce', 'Nuoc cham',
  'Black vinegar sauce', 'Dumpling sauce', 'Gyoza sauce', 'Chili garlic sauce', 'Sambal oelek',
  'Sambal badjak', 'Sambal matah', 'Yuzu kosho', 'Wasabi paste',
  'Pickled ginger sushi',
];

/** Latin and Mexican sauces, salsas, moles and adobos. */
export const LATIN_SAUCES: string[] = [
  'Salsa roja', 'Salsa verde', 'Salsa taquera', 'Salsa ranchera', 'Pico de gallo',
  'Roasted tomato salsa', 'Tomatillo salsa', 'Habanero salsa', 'Mango salsa', 'Pineapple salsa',
  'Corn salsa', 'Black bean and corn salsa', 'Chipotle salsa', 'Smoky chipotle salsa', 'Red enchilada sauce',
  'Green enchilada sauce', 'Mole sauce', 'Mole poblano', 'Adobo sauce', 'Chipotle in adobo',
  'Taco sauce', 'Picante sauce', 'Queso sauce', 'Nacho cheese sauce', 'Red chile sauce',
  'Green chile sauce', 'Chimichurri sauce', 'Peruvian ají verde', 'Ají amarillo paste', 'Piri piri sauce',
  'Mojo sauce', 'Mojo criollo', 'Garlic mojo', 'Sofrito', 'Recaito',
  'Cuban mojo marinade', 'Achiote paste', 'Cochinita pibil marinade', 'Barbacoa sauce', 'Chile pasado sauce',
];

/** Hot sauces. Every item gets a plain and an organic version. */
export const HOT_SAUCES: string[] = [
  'Cayenne hot sauce', 'Habanero hot sauce', 'Jalapeno hot sauce', 'Chipotle hot sauce', 'Louisiana-style hot sauce',
  'Buffalo hot sauce', 'Green jalapeno hot sauce', 'Extra-hot cayenne sauce', 'Smoked habanero sauce', 'Mango habanero sauce',
  'Verde hot sauce', 'Ghost pepper hot sauce', 'Carolina Reaper hot sauce', 'Scotch bonnet hot sauce', 'Peri peri hot sauce',
  'Thai sweet chili sauce', 'Sriracha hot sauce', 'Gochujang hot sauce', 'Black garlic hot sauce', 'Truffle hot sauce',
  'Garlic hot sauce', 'Lime hot sauce', 'Serrano hot sauce', 'Arbol hot sauce', 'Pequin hot sauce',
];

/** Mustards, mayonnaises and aiolis. */
export const MUSTARDS: string[] = [
  'Yellow mustard', 'Classic yellow mustard', 'Dijon mustard', 'Whole-grain mustard', 'Coarse-ground mustard',
  'Honey mustard', 'Honey Dijon mustard', 'Spicy brown mustard', 'Deli brown mustard', 'Stone-ground mustard',
  'Beer mustard', 'Bourbon mustard', 'Dill mustard', 'Tarragon mustard', 'Horseradish mustard',
  'Sweet hot mustard', 'Chinese hot mustard', 'Wasabi mustard', 'Jalapeno mustard', 'Chipotle mustard',
  'Roasted garlic mustard', 'Apple cider mustard', 'Pretzel mustard', 'German sweet mustard', 'Bavarian sweet mustard',
];

export const MAYO_AIOLI: string[] = [
  'Light mayonnaise', 'Olive oil mayonnaise', 'Avocado oil mayonnaise', 'Canola mayonnaise', 'Vegan mayonnaise',
  'Chipotle mayonnaise', 'Garlic aioli', 'Lemon aioli', 'Saffron aioli', 'Roasted garlic aioli',
  'Remoulade', 'Tartar sauce', 'Horseradish sauce', 'Wasabi mayonnaise',
  'Pesto mayonnaise', 'Basil aioli', 'Truffle aioli', 'Smoked paprika aioli', 'Sriracha aioli',
];

/** Relishes, chutneys and Indian pickles. Every item gets a plain and an organic version. */
export const RELISHES: string[] = [
  'Sweet pickle relish', 'Dill pickle relish', 'Corn relish', 'Pepper relish', 'Onion relish',
  'Cranberry relish', 'Mango chutney', 'Major Grey chutney', 'Tomato chutney', 'Onion chutney',
  'Apple chutney', 'Peach chutney', 'Mint chutney', 'Cilantro chutney', 'Tamarind chutney',
  'Lime pickle', 'Mango pickle', 'Mixed Indian pickle', 'Garlic pickle', 'Bruschetta topping',
  'Caponata', 'Eggplant relish', 'Olive relish', 'Tomato relish', 'Vidalia onion relish',
  'Bread and butter relish', 'Hot pepper relish', 'Jalapeno relish', 'Tomatillo relish',
  'Marinated artichoke relish', 'Roasted red pepper relish', 'Sun-dried tomato relish', 'Zucchini relish', 'Green tomato relish',
  'Chow chow relish', 'Piccalilli', 'Ploughman\'s pickle', 'Date chutney',
  'Ginger chutney', 'Garlic chutney', 'Coconut chutney', 'Peanut chutney', 'Sesame chutney',
];

/** Barbecue sauces and marinades. */
export const BBQ_MARINADES: string[] = [
  'Original BBQ sauce', 'Sweet BBQ sauce', 'Smoky BBQ sauce', 'Spicy BBQ sauce', 'Honey BBQ sauce',
  'Brown sugar BBQ sauce', 'Kansas City BBQ sauce', 'Texas BBQ sauce', 'Carolina mustard BBQ sauce', 'Carolina vinegar BBQ sauce',
  'Jerk marinade', 'Jerk sauce', 'Teriyaki marinade', 'Herb marinade', 'Garlic herb marinade',
  'Lemon pepper marinade', 'Mojito marinade', 'Chipotle marinade', 'Lime cilantro marinade', 'Fajita marinade',
  'Steak marinade', 'Chicken marinade', 'Pork marinade', 'Greek marinade', 'Tandoori marinade',
  'Shawarma marinade', 'Bulgogi marinade', 'Kalbi marinade', 'Gochujang marinade', 'Miso ginger marinade',
  'Honey garlic marinade', 'Soy ginger marinade', 'Sweet chili marinade', 'Pineapple teriyaki marinade', 'Balsamic herb marinade',
  'Rosemary garlic marinade', 'Red wine marinade', 'White wine herb marinade', 'Beer marinade', 'Coffee marinade',
];

/** Ready-to-use simmer sauces (Indian, Middle Eastern, Southeast Asian). */
export const SIMMER_SAUCES: string[] = [
  'Butter chicken sauce', 'Tikka masala sauce', 'Korma sauce', 'Curry simmer sauce', 'Vindaloo sauce',
  'Jalfrezi sauce', 'Madras sauce', 'Rogan josh sauce', 'Saag sauce', 'Palak paneer sauce',
  'Chana masala sauce', 'Dal makhani sauce', 'Aloo gobi sauce', 'Biryani sauce', 'Makhani sauce',
  'Kadai sauce', 'Kofta sauce', 'Harissa paste', 'Mild harissa', 'Spicy harissa',
  'Rose harissa', 'Tahini sauce', 'Toum garlic sauce', 'Zhug', 'Muhammara',
  'Amba', 'Pomegranate molasses', 'Date syrup', 'Rose water', 'Orange blossom water',
  'Raita', 'Cucumber raita', 'Mint raita', 'Tamarind sauce',
  'Pad thai sauce', 'Pad see ew sauce', 'Thai green curry sauce', 'Thai red curry sauce', 'Thai yellow curry sauce',
  'Massaman curry sauce', 'Panang curry sauce', 'Tom yum soup base', 'Tom kha soup base', 'Pho broth concentrate',
  'Ramen broth concentrate', 'Miso soup base', 'Dashi concentrate', 'Sukiyaki sauce', 'Shabu shabu sauce',
];

/** Broths, stocks and cooking bases. Every item gets a plain and an organic version. */
export const BROTH_NAMES: string[] = [
  'Chicken stock', 'Beef stock', 'Vegetable stock', 'Turkey stock', 'Fish stock',
  'Seafood stock', 'Mushroom stock', 'Roasted vegetable stock', 'Chicken bone broth', 'Beef bone broth',
  'Turkey bone broth', 'Vegetable bone broth', 'Low-sodium chicken broth', 'Low-sodium beef broth', 'Low-sodium vegetable broth',
  'Chicken bouillon cubes', 'Beef bouillon cubes', 'Vegetable bouillon cubes', 'Chicken bouillon paste', 'Beef bouillon paste',
  'Vegetable bouillon paste', 'Mushroom bouillon paste', 'Dashi powder', 'Dashi packets', 'Kombu dashi base',
  'Shiitake dashi base', 'Clam broth', 'Lobster broth', 'Ham stock', 'Pork stock',
  'Lamb stock', 'Venison stock', 'Duck stock', 'Pho soup base', 'Ramen soup base',
  'Onion soup base', 'Garlic broth', 'Ginger broth', 'Tomato broth', 'Miso broth',
  'Bone broth concentrate', 'Stock concentrate', 'Broth concentrate',
];

/** Canned, boxed and carton soups. Every item gets a plain and an organic version. */
export const SOUP_NAMES: string[] = [
  'Chicken noodle soup', 'Chicken and rice soup', 'Chicken and stars soup', 'Chicken tortilla soup', 'Chicken pot pie soup',
  'Beef noodle soup', 'Beef and barley soup', 'Beef stew soup', 'Vegetable beef soup', 'Minestrone soup',
  'Pasta e fagioli soup', 'Italian wedding soup', 'Tuscan vegetable soup', 'Tomato basil soup', 'Creamy tomato soup',
  'Roasted red pepper soup', 'Potato leek soup', 'Baked potato soup', 'Cheddar broccoli soup', 'Broccoli cheese soup',
  'Cream of mushroom soup', 'Cream of chicken soup', 'Cream of celery soup', 'Cream of asparagus soup', 'Cream of potato soup',
  'French onion soup', 'Split pea soup', 'Ham and bean soup', 'Black bean soup', 'Lentil soup',
  'Vegetable lentil soup', 'Chicken gumbo', 'Shrimp gumbo', 'Corn chowder', 'Clam chowder',
  'Manhattan clam chowder', 'New England clam chowder', 'Fish chowder', 'Lobster bisque', 'Tomato bisque',
  'Butternut squash soup', 'Sweet potato soup', 'Carrot ginger soup', 'Pumpkin soup', 'Parsnip soup',
  'Mushroom barley soup', 'Chicken wild rice soup', 'Turkey vegetable soup', 'Chicken orzo soup', 'Chicken dumpling soup',
  'Matzo ball soup', 'Egg drop soup', 'Hot and sour soup', 'Wonton soup', 'Miso soup',
  'Pho soup', 'Tom yum soup', 'Tom kha soup', 'Thai coconut soup', 'Ramen soup',
  'Tortilla soup', 'Pozole', 'Menudo', 'Albondigas soup', 'Caldo de pollo',
  'Caldo de res', 'Sopa de lentejas', 'Gazpacho', 'Vichyssoise', 'Borscht',
  'Cabbage soup', 'Kale and white bean soup', 'Sausage and kale soup', 'Italian sausage soup', 'Pasta soup',
  'Vegetable soup', 'Spring vegetable soup', 'Summer vegetable soup', 'Winter vegetable soup', 'Barley vegetable soup',
];

/** Flours, meals and starches. Every item gets a plain and an organic version. */
export const FLOUR_NAMES: string[] = [
  'All-purpose flour', 'Unbleached all-purpose flour', 'Bleached all-purpose flour', 'Bread flour', 'Pastry flour',
  'Cake flour', 'Whole-wheat flour', 'White whole-wheat flour', 'Whole-wheat pastry flour', 'Self-rising flour',
  'Gluten-free all-purpose flour', 'Gluten-free baking flour', 'Almond flour', 'Almond meal', 'Super-fine almond flour',
  'Coconut flour', 'Cassava flour', 'Chickpea flour', 'White rice flour', 'Brown rice flour',
  'Sweet rice flour', 'Tapioca flour', 'Tapioca starch', 'Potato starch', 'Potato flour',
  'Cornstarch', 'Corn flour', 'Masa harina', 'Semolina flour', '00 flour',
  'Rye flour', 'Pumpernickel flour', 'Barley flour', 'Buckwheat flour', 'Millet flour',
  'Sorghum flour', 'Teff flour', 'Oat flour', 'Quinoa flour', 'Spelt flour',
  'Einkorn flour', 'Amaranth flour', 'Chestnut flour', 'Hemp flour', 'Peanut flour',
  'Mesquite flour', 'Tigernut flour', 'Banana flour', 'Plantain flour', 'Arrowroot flour',
  'Rice bran', 'Oat fiber', 'Psyllium husk powder', 'Flaxseed meal', 'Chia seed meal',
];

/** Baking sugars, chocolates, extracts, leaveners and mixes. */
export const SUGAR_NAMES: string[] = [
  'Granulated sugar', 'Cane sugar', 'Organic cane sugar', 'Turbinado sugar', 'Raw sugar',
  'Demerara sugar', 'Light muscovado sugar', 'Dark muscovado sugar', 'Light brown sugar', 'Dark brown sugar',
  'Powdered sugar', 'Confectioners sugar', 'Coconut sugar', 'Maple sugar', 'Date sugar',
  'Monk fruit sweetener', 'Erythritol', 'Granular stevia', 'Liquid stevia', 'Xylitol',
  'Allulose', 'Brown sugar substitute', 'Powdered erythritol', 'Golden caster sugar', 'Gelling sugar',
];

export const CHOCOLATE_NAMES: string[] = [
  'Semisweet chocolate chips', 'Milk chocolate chips', 'Dark chocolate chips', 'Bittersweet chocolate chips', 'White chocolate chips',
  'Mini chocolate chips', 'Chocolate chunks', 'Semisweet chocolate bar', 'Bittersweet chocolate bar', 'Dark chocolate bar',
  'Milk chocolate bar', 'White chocolate bar', 'Unsweetened chocolate', 'Baking chocolate', 'Cocoa powder',
  'Dutch-process cocoa powder', 'Natural cocoa powder', 'Cacao nibs', 'Cacao powder', 'Chocolate wafers',
  'Ruby chocolate', 'Milk chocolate chunks', 'Dark chocolate chunks', 'White chocolate chunks', 'Carob chips',
  'Carob powder', 'Chocolate sprinkles', 'Rainbow sprinkles', 'Cocoa nibs', 'Mexican chocolate',
];

export const EXTRACT_NAMES: string[] = [
  'Vanilla extract', 'Pure vanilla extract', 'Imitation vanilla extract', 'Vanilla bean paste', 'Almond extract',
  'Lemon extract', 'Peppermint extract', 'Orange extract', 'Maple extract', 'Coconut extract',
  'Coffee extract', 'Anise extract', 'Rum extract', 'Butter extract',
  'Lavender extract', 'Peach extract', 'Strawberry extract', 'Banana extract', 'Hazelnut extract',
];

export const LEAVENER_NAMES: string[] = [
  'Baking powder', 'Double-acting baking powder', 'Baking soda', 'Active dry yeast', 'Instant yeast',
  'Rapid-rise yeast', 'Cream of tartar', 'Unflavored gelatin', 'Agar powder', 'Pectin',
  'Meringue powder', 'Egg replacer', 'Vital wheat gluten', 'Dough conditioner', 'Sourdough starter',
  'Fresh yeast', 'Brewer\'s yeast', 'Nutritional yeast', 'Bread improver', 'Cake yeast',
];

export const BAKING_MIX_NAMES: string[] = [
  'Yellow cake mix', 'Chocolate cake mix', 'Vanilla cake mix', 'Devil\'s food cake mix', 'White cake mix',
  'Lemon cake mix', 'Spice cake mix', 'Red velvet cake mix', 'Carrot cake mix', 'Brownie mix',
  'Fudge brownie mix', 'Blondie mix', 'Cornbread mix', 'Blueberry muffin mix', 'Banana nut muffin mix',
  'Chocolate chip muffin mix', 'Biscuit mix', 'Chocolate chip cookie mix', 'Sugar cookie mix', 'Oatmeal cookie mix',
  'Peanut butter cookie mix', 'Pie crust mix', 'Pizza crust mix', 'Bread mix', 'Gluten-free cake mix',
  'Gluten-free brownie mix', 'Gluten-free cornbread mix', 'Organic cake mix', 'Waffle mix', 'Crepe mix',
  'Pancake and waffle mix', 'Scone mix', 'Cinnamon roll mix', 'Coffee cake mix', 'Upside-down cake mix',
];
