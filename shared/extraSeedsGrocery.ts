// Seed names for the expanded ingredient catalog: meat, seafood, dairy, eggs,
// bakery and plant proteins. Names are common market names, not brands.

export interface PackSeed {
  unit: string;
  pack: string;
  size: number;
  price: number;
  names: string[];
}

/** Meat and poultry cuts. Every item also gets an organic version. */
export const MEAT_GROUPS: PackSeed[] = [
  {
    unit: 'lb',
    pack: '1.5 lb pack',
    size: 1.5,
    price: 6.99,
    names: [
      'Whole chicken', 'Chicken leg quarters', 'Chicken drumsticks', 'Chicken wings', 'Chicken wingettes',
      'Chicken flats', 'Bone-in chicken thighs', 'Skinless chicken thighs', 'Chicken breast halves', 'Chicken breast tenders',
      'Thin-sliced chicken breast', 'Chicken liver', 'Chicken hearts', 'Chicken gizzards', 'Chicken feet',
      'Chicken backbones',
    ],
  },
  {
    unit: 'lb',
    pack: '1.25 lb pack',
    size: 1.25,
    price: 6.49,
    names: [
      'Whole turkey', 'Turkey breast', 'Bone-in turkey breast', 'Turkey thighs', 'Turkey drumsticks',
      'Turkey wings', 'Turkey tenderloins', 'Turkey cutlets', 'Turkey liver', 'Turkey giblets',
      'Turkey necks',
    ],
  },
  {
    unit: 'lb',
    pack: '1 lb pack',
    size: 1,
    price: 9.99,
    names: [
      'Beef chuck roast', 'Beef round roast', 'Beef sirloin roast', 'Beef rump roast', 'Beef brisket',
      'Beef short ribs', 'Beef back ribs', 'Beef plate short ribs', 'Beef oxtail', 'Beef shank',
      'Beef ribeye steak', 'Beef sirloin steak', 'Beef strip steak', 'Beef tenderloin steak', 'Beef filet mignon',
      'Beef T-bone steak', 'Beef porterhouse steak', 'Beef tri-tip', 'Beef hanger steak', 'Beef skirt steak',
      'Beef flap steak', 'Beef cube steak', 'Beef round steak', 'Beef eye of round roast', 'Beef top round steak',
      'Beef bottom round roast', 'Beef mock tender', 'Beef tongue', 'Beef liver', 'Beef heart',
      'Beef kidney', 'Beef cheek', 'Beef marrow bones', 'Beef soup bones',
    ],
  },
  {
    unit: 'lb',
    pack: '1.25 lb pack',
    size: 1.25,
    price: 5.49,
    names: [
      'Pork shoulder', 'Pork butt', 'Pork loin roast', 'Pork tenderloin', 'Pork chops',
      'Bone-in pork chops', 'Boneless pork chops', 'Pork rib chops', 'Pork loin chops', 'Pork spare ribs',
      'Baby back ribs', 'St. Louis ribs', 'Pork belly', 'Pork belly slices', 'Pork jowl',
      'Pork hock', 'Pork shank', 'Pork feet', 'Pork liver', 'Pork heart',
      'Pork kidney', 'Pork cheek', 'Pork sirloin', 'Pork cutlets',
    ],
  },
  {
    unit: 'lb',
    pack: '1 lb pack',
    size: 1,
    price: 9.49,
    names: [
      'Leg of lamb', 'Lamb shoulder', 'Lamb loin chops', 'Lamb rib chops', 'Lamb shoulder chops',
      'Lamb sirloin chops', 'Lamb shank', 'Lamb neck', 'Lamb breast', 'Lamb rack',
      'Lamb liver', 'Lamb heart', 'Lamb kidney', 'Lamb tongue', 'Lamb cutlets',
      'Lamb stew meat',
    ],
  },
  {
    unit: 'lb',
    pack: '1 lb pack',
    size: 1,
    price: 10.99,
    names: [
      'Veal chop', 'Veal scaloppine', 'Veal shoulder', 'Veal shank', 'Veal breast',
      'Veal cutlet', 'Veal liver', 'Veal stew meat',
    ],
  },
  {
    unit: 'lb',
    pack: '1.5 lb pack',
    size: 1.5,
    price: 8.99,
    names: ['Whole duck', 'Duck breast', 'Duck legs', 'Duck wings', 'Duck liver', 'Whole goose'],
  },
  {
    unit: 'lb',
    pack: '1 lb pack',
    size: 1,
    price: 5.99,
    names: [
      'Ground beef 80/20', 'Ground beef 85/15', 'Ground beef 90/10', 'Ground beef 93/7', 'Ground chuck',
      'Ground sirloin', 'Ground round', 'Ground turkey 85/15', 'Ground turkey 93/7', 'Ground turkey 99% fat-free',
      'Ground chicken', 'Ground chicken breast', 'Ground pork', 'Ground lamb', 'Ground bison',
      'Ground venison', 'Ground elk', 'Ground duck',
    ],
  },
  {
    unit: 'lb',
    pack: '1 lb pack',
    size: 1,
    price: 5.99,
    names: [
      'Breakfast sausage links', 'Breakfast sausage patties', 'Italian sausage links', 'Mild Italian sausage', 'Hot Italian sausage',
      'Italian turkey sausage', 'Chicken sausage', 'Chicken apple sausage', 'Chorizo', 'Mexican chorizo',
      'Spanish chorizo', 'Bratwurst', 'Beer bratwurst', 'Kielbasa', 'Andouille sausage',
      'Boudin sausage', 'Merguez sausage', 'Bangers', 'Cumberland sausage', 'Polish sausage',
      'Smoked sausage', 'Summer sausage', 'Pepperoni', 'Turkey pepperoni', 'Salami',
      'Genoa salami', 'Hard salami', 'Soppressata', 'Prosciutto', 'Pancetta',
      'Guanciale', 'Mortadella', 'Capicola', 'Bresaola', 'Jamón serrano',
      'Speck', 'Bacon', 'Thick-cut bacon', 'Center-cut bacon', 'Applewood smoked bacon',
      'Turkey bacon', 'Canadian bacon', 'Peameal bacon', 'Pork roll', 'Bockwurst',
      'Weisswurst', 'Frankfurters', 'Vienna sausage', 'Liverwurst', 'Braunschweiger',
      'Corned beef', 'Pastrami',
    ],
  },
  {
    unit: 'each',
    pack: '8 ct pack',
    size: 8,
    price: 4.49,
    names: ['Hot dogs', 'Beef hot dogs', 'Turkey hot dogs', 'Chicken hot dogs', 'Cocktail franks'],
  },
  {
    unit: 'oz',
    pack: '8 oz package',
    size: 8,
    price: 5.49,
    names: [
      'Deli roast beef', 'Deli smoked turkey', 'Deli honey ham', 'Deli Black Forest ham', 'Deli Virginia ham',
      'Deli chicken breast', 'Deli salami', 'Deli mortadella', 'Deli pepperoni', 'Deli prosciutto',
      'Deli bologna', 'Deli liverwurst', 'Deli corned beef', 'Deli pastrami', 'Deli smoked chicken',
      'Deli roasted turkey breast', 'Deli capicola', 'Deli sopressata',
    ],
  },
];

/** Game meats. These are sold wild or ranch-raised, so no organic version is added. */
export const GAME_GROUP: PackSeed = {
  unit: 'lb',
  pack: '1 lb pack',
  size: 1,
  price: 11.49,
  names: [
    'Bison ribeye', 'Bison sirloin', 'Bison brisket', 'Bison stew meat', 'Bison burger patties',
    'Venison loin', 'Venison stew meat', 'Venison chops', 'Elk steak', 'Elk stew meat',
  ],
};

/** Fish fillets, whole fish and steaks. */
export const FISH_GROUP: PackSeed = {
  unit: 'lb',
  pack: '1 lb fillet',
  size: 1,
  price: 9.99,
  names: [
    'Atlantic cod fillets', 'Pacific cod fillets', 'Haddock fillets', 'Halibut fillets', 'Alaskan pollock fillets',
    'Tilapia fillets', 'Rainbow trout fillets', 'Steelhead fillets', 'Arctic char fillets', 'Sea bass fillets',
    'Chilean sea bass fillets', 'Black sea bass fillets', 'Red snapper fillets', 'Yellowtail snapper fillets', 'Mahi mahi fillets',
    'Tuna steaks', 'Yellowfin tuna steaks', 'Albacore tuna steaks', 'Bigeye tuna steaks', 'Bluefin tuna steaks',
    'Atlantic salmon fillets', 'Coho salmon fillets', 'Sockeye salmon fillets', 'King salmon fillets', 'Pink salmon fillets',
    'Keta salmon fillets', 'Salmon steaks', 'Halibut steaks', 'Swordfish steaks', 'Catfish fillets',
    'Flounder fillets', 'Sole fillets', 'Dover sole fillets', 'Grouper fillets', 'Red grouper fillets',
    'Black grouper fillets', 'Monkfish fillets', 'Rockfish fillets', 'Perch fillets', 'Walleye fillets',
    'Northern pike fillets', 'Hake fillets', 'Whiting fillets', 'Turbot fillets', 'Branzino fillets',
    'Barramundi fillets', 'Swai fillets', 'Basa fillets', 'Mackerel fillets', 'Spanish mackerel fillets',
    'King mackerel fillets', 'Pompano fillets', 'Tilefish fillets', 'Sablefish fillets', 'Black cod fillets',
    'Skate wings', 'Lingcod fillets', 'Ocean perch fillets', 'Orange roughy fillets', 'Bluefish fillets',
    'Amberjack fillets', 'Cobia fillets', 'Plaice fillets', 'Lemon sole fillets', 'Whole branzino',
    'Whole dorade', 'Whole sea bass', 'Whole red snapper', 'Whole tilapia', 'Whole trout',
    'Whole mackerel', 'Whole striped bass', 'Whole pompano', 'Whole sardines', 'Whole yellowtail',
    'Smoked salmon', 'Cold-smoked salmon', 'Hot-smoked salmon', 'Smoked trout', 'Smoked mackerel',
    'Smoked whitefish', 'Smoked sablefish', 'Smoked sturgeon', 'Kippered herring', 'Pickled herring',
    'Rollmops herring', 'Gravlax', 'Lox',
  ],
};

/** Canned and jarred seafood. */
export const CANNED_SEAFOOD: PackSeed = {
  unit: 'can',
  pack: '5 oz can',
  size: 1,
  price: 2.29,
  names: [
    'Canned albacore tuna', 'Canned chunk light tuna', 'Canned solid white tuna', 'Canned yellowfin tuna', 'Canned skipjack tuna',
    'Canned tongol tuna', 'Canned tuna in olive oil', 'Canned smoked tuna', 'Canned pink salmon', 'Canned red salmon',
    'Canned sockeye salmon', 'Canned smoked salmon', 'Canned sardines in water', 'Canned sardines in olive oil', 'Canned sardines in tomato sauce',
    'Canned smoked sardines', 'Canned anchovies', 'Canned white anchovies', 'Canned mackerel in water', 'Canned mackerel in olive oil',
    'Canned smoked mackerel', 'Canned cod liver', 'Canned chopped clams', 'Canned whole baby clams', 'Canned minced clams',
    'Canned smoked oysters', 'Canned mussels', 'Canned squid', 'Canned octopus', 'Canned crabmeat',
    'Canned lump crabmeat', 'Canned herring', 'Canned trout', 'Canned sardines with bones', 'Jarred anchovies in oil',
    'Jarred smoked oysters', 'Jarred pickled herring', 'Jarred calamari', 'Jarred octopus salad', 'Bottled clam juice',
  ],
};

/** Fresh and frozen shellfish, plus a few ready-made seafood items. */
export const SHELLFISH_GROUP: PackSeed = {
  unit: 'lb',
  pack: '1 lb bag',
  size: 1,
  price: 10.49,
  names: [
    'Sea scallops', 'Bay scallops', 'Dry-packed sea scallops', 'Wet-packed sea scallops', 'Frozen sea scallops',
    'Frozen bay scallops', 'Black mussels', 'Mediterranean mussels', 'Green-lipped mussels', 'Frozen mussels',
    'Littleneck clams', 'Cherrystone clams', 'Manila clams', 'Razor clams', 'Frozen clams',
    'Blue point oysters', 'Kumamoto oysters', 'Pacific oysters', 'Shucked oysters', 'King crab legs',
    'Snow crab legs', 'Dungeness crab', 'Blue crab', 'Soft-shell crab', 'Stone crab claws',
    'Frozen crab legs', 'Live lobster', 'Lobster tails', 'Frozen lobster tails', 'Crawfish',
    'Frozen crawfish tails', 'Calamari rings', 'Whole squid', 'Baby octopus', 'Frozen octopus',
    'Breaded shrimp', 'Coconut shrimp', 'Popcorn shrimp', 'Frozen fish sticks', 'Crab cakes',
    'Salmon burgers',
  ],
};

/** Plant proteins and meat alternatives. */
export const PLANT_PROTEIN: PackSeed = {
  unit: 'oz',
  pack: '16 oz package',
  size: 16,
  price: 5.49,
  names: [
    'Extra-firm tofu', 'Silken tofu', 'Soft tofu', 'Medium tofu', 'Smoked tofu',
    'Baked tofu', 'Organic firm tofu', 'Tempeh', 'Smoked tempeh', 'Flax tempeh',
    'Organic tempeh', 'Seitan', 'Seitan strips', 'Seitan cutlets', 'Soy curls',
    'Textured vegetable protein', 'Plant-based ground beef', 'Plant-based burger patties', 'Plant-based chicken strips', 'Plant-based sausage links',
    'Plant-based meatballs', 'Canned young jackfruit', 'Veggie hot dogs', 'Veggie burger patties',
  ],
};

/** Cheeses that are usually sold in blocks, shredded or sliced. Every item gets all four forms. */
export const CHEESE_HARD: string[] = [
  'Cheddar', 'Mild cheddar', 'Medium cheddar', 'Sharp cheddar', 'Extra-sharp cheddar',
  'Aged cheddar', 'White cheddar', 'Smoked cheddar', 'Colby', 'Colby Jack',
  'Monterey Jack', 'Pepper Jack', 'Gouda', 'Smoked gouda', 'Aged gouda',
  'Edam', 'Emmental', 'Gruyere', 'Swiss', 'Jarlsberg',
  'Havarti', 'Dill havarti', 'Muenster', 'Provolone', 'Sharp provolone',
  'Smoked provolone', 'Fontina', 'Asiago', 'Parmesan', 'Parmigiano Reggiano',
  'Pecorino Romano', 'Pecorino Toscano', 'Manchego', 'Idiazabal', 'Mahon',
  'Comte', 'Beaufort', 'Abondance', 'Tomme de Savoie', 'Raclette',
  'Reblochon', 'Morbier', 'Ossau-Iraty', 'Cantal', 'Saint-Nectaire',
  'Appenzeller', 'Tilsit', 'Butterkase', 'Limburger', 'Port Salut',
  'Lancashire', 'Cheshire', 'Double Gloucester', 'Red Leicester', 'Wensleydale',
  'Caerphilly', 'American cheese', 'Queso Chihuahua', 'Queso Menonita', 'Kasseri',
  'Kefalotyri', 'Graviera', 'Halloumi', 'Paneer', 'Scamorza',
  'Caciocavallo', 'Toma', 'Bra', 'Grana Padano', 'Piave',
  'Gouda with cumin', 'Leyden cheese', 'Friesekaas', 'Maasdam', 'Leerdammer',
];

/** Soft, fresh and blue cheeses. Every item gets a plain and an organic version. */
export const CHEESE_SOFT: string[] = [
  'Brie', 'Camembert', 'Triple-creme Brie', 'Burrata', 'Fresh mozzarella',
  'Buffalo mozzarella', 'Oaxaca cheese', 'Queso fresco', 'Queso blanco', 'Cotija',
  'Goat cheese', 'Aged goat cheese', 'Sheep milk cheese', 'Feta', 'Bulgarian feta',
  'Israeli feta', 'Whole-milk ricotta', 'Part-skim ricotta', 'Sheep\'s-milk ricotta', 'Buffalo ricotta',
  'Mascarpone', 'Whipped cream cheese', 'Chive cream cheese', 'Strawberry cream cheese', 'Neufchatel',
  'Garlic herb soft cheese', 'Quark', 'Fromage blanc', 'Roquefort', 'Gorgonzola',
  'Gorgonzola dolce', 'Stilton', 'Danish Blue', 'Blue cheese', 'Cabrales',
  'Valdeon', 'Cashel Blue', 'Gorgonzola piccante', 'Bleu d\'Auvergne', 'Fourme d\'Ambert',
  'Shropshire Blue', 'Dorset Blue',
];

/** Cheeses that are also sold crumbled. */
export const CHEESE_CRUMBLE: string[] = ['Feta', 'Bulgarian feta', 'Blue cheese', 'Roquefort', 'Gorgonzola', 'Goat cheese', 'Cotija', 'Queso fresco'];

export const YOGURT_STYLES: string[] = ['Greek yogurt', 'whole-milk yogurt', 'low-fat yogurt', 'skyr', 'plant-based yogurt', 'organic Greek yogurt'];
export const YOGURT_FLAVORS: string[] = [
  'Vanilla', 'Strawberry', 'Blueberry', 'Raspberry', 'Blackberry', 'Peach', 'Mango', 'Cherry', 'Banana', 'Lemon',
  'Lime', 'Key lime', 'Apple cinnamon', 'Honey', 'Maple', 'Pumpkin spice', 'Caramel', 'Chocolate', 'Coffee', 'Coconut',
  'Passion fruit', 'Guava', 'Pomegranate', 'Fig', 'Mixed berry', 'Boysenberry', 'Apricot', 'Orange', 'Pineapple', 'Chai',
];

/** Milks and creamers with their own names (the organic milks are added by the builder). */
export const MILK_NAMES: string[] = [
  '2% milk', '1% milk', 'Skim milk', 'Fat-free milk', 'Lactose-free whole milk',
  'Lactose-free 2% milk', 'Lactose-free skim milk', 'A2 milk', 'Goat milk', 'Sheep milk',
  'Buffalo milk', 'Evaporated milk', 'Sweetened condensed milk', 'Nonfat dry milk', 'Buttermilk',
  'Cultured buttermilk', 'Chocolate milk', 'Strawberry milk',
];

export const CREAM_NAMES: string[] = [
  'Heavy whipping cream', 'Heavy cream', 'Light whipping cream', 'Half-and-half', 'Sour cream',
  'Light sour cream', 'Creme fraiche', 'Mexican crema', 'Clotted cream', 'Double cream',
  'Whipping cream', 'Coconut cream', 'Cashew cream', 'Oat cream',
];

export const BUTTER_NAMES: string[] = [
  'Salted butter', 'European-style butter', 'Cultured butter', 'Clarified butter', 'Ghee',
  'Whipped butter', 'Grass-fed butter', 'Organic salted butter', 'Organic unsalted butter', 'Goat butter',
  'Herb butter', 'Garlic butter', 'Cinnamon butter',
];

export const EGG_NAMES: string[] = [
  'Cage-free eggs', 'Organic eggs', 'Pasture-raised eggs', 'Free-range eggs', 'Brown eggs',
  'White eggs', 'Extra-large eggs', 'Jumbo eggs', 'Duck eggs', 'Quail eggs',
  'Goose eggs', 'Liquid egg whites', 'Liquid egg yolks', 'Pasteurized eggs', 'Omega-3 eggs',
];

/** Plant-based milks (kept separate so their allergen and group tags stay plant-only). */
export const PLANT_MILK_NAMES: string[] = [
  'Almond milk', 'Unsweetened almond milk', 'Vanilla almond milk', 'Oat milk', 'Extra-creamy oat milk',
  'Chocolate oat milk', 'Soy milk', 'Unsweetened soy milk', 'Vanilla soy milk', 'Coconut milk beverage',
  'Cashew milk', 'Rice milk', 'Pea milk', 'Macadamia milk', 'Hemp milk',
  'Flax milk',
];

/** Ice cream, gelato and frozen desserts. Every flavor gets each style. */
export const ICE_CREAM_FLAVORS: string[] = [
  'Vanilla', 'Chocolate', 'Strawberry', 'Mint chocolate chip', 'Chocolate chip cookie dough', 'Cookies and cream', 'Rocky road',
  'Butter pecan', 'Coffee', 'Mocha almond fudge', 'Chocolate fudge brownie', 'French vanilla', 'Neapolitan', 'Strawberry cheesecake',
  'Cherry vanilla', 'Birthday cake', 'Pistachio', 'Rum raisin', 'Salted caramel', 'Dark chocolate',
  'White chocolate raspberry', 'Triple chocolate', 'Peanut butter cup', 'Chocolate peanut butter', 'Coconut',
  'Mango', 'Lemon', 'Raspberry', 'Black raspberry', 'Green tea', 'Dulce de leche', 'Praline',
  'Spumoni', 'Tiramisu', 'Caramel', 'Banana', 'Pumpkin', 'Ginger',
];

/** Bakery breads. Every item gets a plain and an organic version. */
export const BREAD_NAMES: string[] = [
  'Sourdough bread', 'White bread', 'Whole wheat bread', 'Multigrain bread', 'Rye bread',
  'Pumpernickel bread', 'Marble rye bread', 'Seeded rye bread', 'Oat bread', 'Honey wheat bread',
  'Potato bread', 'Brioche bread', 'Challah', 'Italian bread', 'French bread',
  'Ciabatta', 'Focaccia', 'Baguette', 'Boule', 'Batard',
  'Pullman loaf', 'Milk bread', 'Japanese milk bread', 'Low-carb bread', 'Keto bread',
  'Gluten-free bread', 'Flaxseed bread', 'Sprouted grain bread', 'Seven-grain bread', 'Ancient grain bread',
  'Cornbread', 'Jalapeno cheddar bread', 'Cheese bread', 'Garlic bread', 'Herb bread',
  'Olive bread', 'Walnut bread', 'Raisin bread', 'Cinnamon swirl bread', 'Banana bread',
  'Zucchini bread', 'Pumpkin bread', 'Country sourdough', 'San Francisco sourdough', 'Pain de campagne',
  'Pain au levain', 'Pane rustica', 'Pugliese', 'Schiacciata', 'Pizza bianca',
  'English muffin bread', 'Scottish bannock', 'Soda bread', 'Irish soda bread', 'Brown soda bread',
  'Cranberry walnut bread', 'Sun-dried tomato bread', 'Rosemary bread', 'Kalamata olive bread', 'Sesame bread',
  'Poppy seed bread', 'Onion bread', 'Dill bread', 'Beer bread', 'Buttermilk bread',
  'Amaranth bread', 'Quinoa bread', 'Teff bread', 'Spelt bread', 'Kamut bread',
  'Einkorn bread', 'Buckwheat bread', 'Rice bread', 'Cassava bread', 'Coconut flour bread',
  'Almond flour bread', 'Cauliflower bread', 'Cloud bread', 'Matzo', 'Bagel bread',
];

/** Bagels, buns, rolls, English muffins and similar small baked goods. */
export const ROLL_NAMES: string[] = [
  'Plain bagels', 'Everything bagels', 'Sesame bagels', 'Poppy seed bagels', 'Asiago bagels',
  'Cinnamon raisin bagels', 'Blueberry bagels', 'Chocolate chip bagels', 'Onion bagels', 'Garlic bagels',
  'Whole wheat bagels', 'Multigrain bagels', 'Pumpernickel bagels', 'Salt bagels', 'Egg bagels',
  'Jalapeno cheddar bagels', 'French toast bagels', 'Pretzel bagels', 'Plain English muffins', 'Whole wheat English muffins',
  'Sourdough English muffins', 'Cinnamon raisin English muffins', 'Gluten-free English muffins', 'Classic burger buns', 'Sesame burger buns',
  'Brioche buns', 'Whole wheat burger buns', 'Potato buns', 'Pretzel buns', 'Onion buns',
  'Gluten-free burger buns', 'Hot dog buns', 'Whole wheat hot dog buns', 'Brioche hot dog buns', 'Dinner rolls',
  'Whole wheat dinner rolls', 'Slider rolls', 'Pretzel rolls', 'Kaiser rolls', 'Ciabatta rolls',
  'Hoagie rolls', 'Sub rolls', 'Bolillo rolls', 'Telera rolls', 'Tortas rolls',
  'Croissants', 'Chocolate croissants', 'Almond croissants', 'Pain au chocolat', 'Cinnamon rolls',
  'Sticky buns', 'Blueberry muffins', 'Bran muffins', 'Corn muffins', 'Chocolate chip muffins',
  'Banana nut muffins', 'Cranberry orange muffins', 'Lemon poppy seed muffins', 'Pumpkin muffins', 'Apple cinnamon muffins',
  'Glazed donuts', 'Chocolate frosted donuts', 'Jelly donuts', 'Cake donuts', 'Blueberry scones',
  'Cranberry orange scones', 'Cinnamon scones', 'Chocolate chip scones', 'Buttermilk biscuits', 'Cheddar biscuits',
  'Pound cake', 'Coffee cake', 'Apple turnovers', 'Danish pastries', 'Cheese danish',
  'Fruit danish', 'Brownies', 'Blondies', 'Cupcakes', 'Vanilla cupcakes',
  'Chocolate cupcakes', 'Eclairs', 'Cream puffs', 'Fruit tarts', 'Lemon bars',
];

/** Tortillas, flatbreads, wrappers and fresh doughs. Every item gets a plain and an organic version. */
export const FLATBREAD_NAMES: string[] = [
  'Whole wheat tortillas', 'Spinach tortillas', 'Tomato basil tortillas', 'Low-carb tortillas', 'Almond flour tortillas',
  'Sprouted corn tortillas', 'Tostada shells', 'Yellow taco shells', 'White taco shells', 'Blue taco shells',
  'Pita bread', 'Whole wheat pita bread', 'Naan', 'Garlic naan', 'Whole wheat naan',
  'Roti', 'Paratha', 'Aloo paratha', 'Lavash',
  'Wonton wrappers', 'Egg roll wrappers', 'Spring roll wrappers', 'Dumpling wrappers',
  'Gyoza wrappers', 'Phyllo dough', 'Puff pastry', 'Pie crusts', 'Refrigerated pizza dough',
  'Whole wheat pizza dough', 'Crescent roll dough', 'Biscuit dough', 'Croissant dough',
  'Arepa dough', 'Pupusa dough', 'Masa dough', 'Tortilla dough', 'Empanada wrappers',
  'Samosa wrappers', 'Crepe shells', 'Tamale wrappers',
];
