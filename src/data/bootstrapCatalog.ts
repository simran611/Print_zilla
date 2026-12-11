import type { Category } from '../types';
import type { HomeCatalogResponse } from '../services/productService';

export const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  "figurines": "/images/products/dragon-figurine.jpg",
  "anime-figures": "/images/products/dragon-figurine-alt.jpg",
  "lamps-lighting": "/images/products/voronoi-lamp.jpg",
  "portraits": "/images/products/lithophane-portrait.jpg",
  "miniatures": "/images/products/miniature-knight.jpg",
  "home-decor": "/images/products/geometric-vase.jpg",
  "keychains": "/images/products/dragon-keychain.jpg",
  "desk-accessories": "/images/products/desk-organizer.jpg",
  "toys": "/images/products/kinetic-cube.jpg",
  "animals": "/images/products/articulated-wolf.jpg",
  "couple-gifts": "/images/products/couple-sculpture.jpg",
  "personalized-gifts": "/images/products/monogram-frame.jpg",
  "architectural": "/images/products/architectural-model.jpg"
};

export const BOOTSTRAP_HOME_DATA: HomeCatalogResponse = {
  "categories": [
    {
      "id": "figurines",
      "slug": "figurines",
      "name": "Figurines",
      "description": "Collector-grade resin & silk PLA character sculptures",
      "image": "/api/v1/media/6323a321-c2cd-4efa-b694-8d62d0703ec6",
      "itemCount": 85,
      "featured": true
    },
    {
      "id": "lamps-lighting",
      "slug": "lamps-lighting",
      "name": "Lamps & Lighting",
      "description": "Warm architectural Voronoi, moon & ambient lamps",
      "image": "/api/v1/media/62387578-7cd7-4679-b046-bca1dbc286cd",
      "itemCount": 45,
      "featured": true
    },
    {
      "id": "anime-figures",
      "slug": "anime-figures",
      "name": "Anime & Action Figures",
      "description": "Poseable action figures, anime collectibles, mecha & cosplay props",
      "image": "/images/products/dragon-figurine.jpg",
      "itemCount": 0,
      "featured": true
    },
    {
      "id": "portraits",
      "slug": "portraits",
      "name": "Portraits",
      "description": "Backlit custom 3D lithophanes & relief busts",
      "image": "/api/v1/media/8cc86c58-f24f-4e53-b37f-a660444f2f8f",
      "itemCount": 2,
      "featured": true
    },
    {
      "id": "miniatures",
      "slug": "miniatures",
      "name": "Miniatures",
      "description": "Ultra-high-resolution 8K resin tabletop & display pieces",
      "image": "/api/v1/media/36039a40-aba1-41a8-bea2-8a04845cb623",
      "itemCount": 25,
      "featured": true
    },
    {
      "id": "home-decor",
      "slug": "home-decor",
      "name": "Home Decor",
      "description": "Sculptural spiral vases, wall geometry & planters",
      "image": "/api/v1/media/260ce910-c454-4000-8585-f3dd2ed777bf",
      "itemCount": 13,
      "featured": true
    },
    {
      "id": "keychains",
      "slug": "keychains",
      "name": "Keychains",
      "description": "Articulated pocket collectibles & custom name tags",
      "image": "/api/v1/media/8ff0889f-74d6-400b-bda1-acc3f9c3e5ba",
      "itemCount": 12,
      "featured": true
    },
    {
      "id": "desk-accessories",
      "slug": "desk-accessories",
      "name": "Desk Accessories",
      "description": "Modular organizers, headphone stands & cable docks",
      "image": "/api/v1/media/06bd8ea7-728b-4e65-9070-d919312de3ab",
      "itemCount": 17,
      "featured": true
    },
    {
      "id": "toys",
      "slug": "toys",
      "name": "Toys",
      "description": "Precision flexi-prints, puzzle cubes & kinetic gear toys",
      "image": "/api/v1/media/451d6016-6a6a-4004-9ced-66b1e3f2f631",
      "itemCount": 5,
      "featured": true
    },
    {
      "id": "animals",
      "slug": "animals",
      "name": "Animals",
      "description": "Articulated wildlife & faceted geometric creatures",
      "image": "/api/v1/media/a7e26d06-e79f-4916-a668-9dbd45131ed7",
      "itemCount": 1,
      "featured": true
    },
    {
      "id": "couple-gifts",
      "slug": "couple-gifts",
      "name": "Couple Gifts",
      "description": "Minimalist embrace sculptures & keepsake frames",
      "image": "/api/v1/media/d1800607-e1a9-4292-a138-7cafd93deffc",
      "itemCount": 1,
      "featured": true
    },
    {
      "id": "personalized-gifts",
      "slug": "personalized-gifts",
      "name": "Personalized Gifts",
      "description": "Engraved monograms, custom dates & bespoke keepsakes",
      "image": "/api/v1/media/d24edd28-9ffc-403a-a633-a75411183365",
      "itemCount": 2,
      "featured": true
    },
    {
      "id": "architectural",
      "slug": "architectural",
      "name": "More & Custom",
      "description": "Architectural scale models, prototypes & bespoke editions",
      "image": "/api/v1/media/9d746e55-e70f-4597-8533-45accb59990f",
      "itemCount": 13,
      "featured": true
    }
  ],
  "sections": {
    "trending": [
      {
        "id": "4b0fd767-eefd-4e68-b80d-37982333cd9e",
        "slug": "infinity-cube-fidget-toy-1572338",
        "name": "Infinity Cube Fidget Toy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/7087d428-3c30-4a25-8db0-5bacba94dc0d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 141740,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "infinity cube",
          "fidget toy",
          "fidget cube",
          "cube",
          "3d printed toy",
          "desk toy",
          "stress relief",
          "gadget",
          "3d printable",
          "3d print",
          "puzzle toy",
          "hand toy",
          "beweglicher wrfel",
          "anti stress",
          "fidget"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "samtig_Stahl",
          "creatorUrl": "https://makerworld.com/en/@samtig_Stahl",
          "designTitle": "Infinity Cube Fidget Toy",
          "makerworldUrl": "https://makerworld.com/en/models/1572338-infinity-cube-fidget-toy",
          "licenseType": "BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7a86f039-7216-444a-867b-f0a666c907a1",
        "slug": "original-3d-benchy-1123776",
        "name": "Original 3D Benchy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/79cc6b96-3c50-4062-b192-8c492698653d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 137956,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "benchy",
          "originalbenchy",
          "original benchy",
          "test",
          "test benchy",
          "3d benchy",
          "free bency",
          "bench mark",
          "p1s",
          "h2c",
          "h2d",
          "a1m",
          "A1",
          "p2s",
          "h2s"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3D Print Concepts",
          "creatorUrl": "https://makerworld.com/en/@3DPrintConcepts",
          "designTitle": "Original 3D Benchy",
          "makerworldUrl": "https://makerworld.com/en/models/1123776-original-3d-benchy",
          "licenseType": "CC0",
          "attributionRequired": false,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5c4b5ebf-602f-4b73-8098-91829175c71b",
        "slug": "aquavortex-veggie-berry-washer-strainer-1520536",
        "name": "AquaVortex Veggie & Berry Washer & Strainer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/a44700de-285f-4076-bf60-dab83212ffec"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 67616,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "vegetable",
          "strainer",
          "fruit",
          "fruits",
          "fruits and vegetables",
          "veggie",
          "aquavortex",
          "kitchen 3d",
          "kitchen 3d print",
          "House",
          "house accessories",
          "cooking",
          "cooking accessories",
          "home"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Giskard Reventlov",
          "creatorUrl": "https://makerworld.com/en/@GiskardReventlo",
          "designTitle": "AquaVortex Veggie & Berry Washer & Strainer",
          "makerworldUrl": "https://makerworld.com/en/models/1520536-aquavortex-vegetable-and-berry-washer-and-strainer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "715ad65c-e456-4ddd-9a35-ebcd014e60e1",
        "slug": "christmas-tree-minimalistic-decor-no-supports-art-3338545",
        "name": "Christmas Tree Minimalistic Decor No Supports Art",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/9d94f43d-8f60-42e3-ac96-f4e3149bc5a8"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 50088,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "Christmas",
          "Christmas\\",
          "christmas",
          "Art",
          "art",
          "art 20",
          "&amp;#39;decor",
          "decor",
          "decoration",
          "decoration 2026",
          "pumpkin",
          "autumn",
          "deer",
          "japandi",
          "3D"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "NowCraft3D",
          "creatorUrl": "https://makerworld.com/en/@NowCraft3D",
          "designTitle": "Christmas Tree Minimalistic Decor No Supports Art",
          "makerworldUrl": "https://makerworld.com/en/models/3338545-christmas-tree-minimalistic-decor-no-supports-art",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "6a0f671d-c934-407f-bf5a-3ce223c0e01f",
        "slug": "ultra-sharp-bambu-bed-scraper-v2-multicolor-1794940",
        "name": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/007afd6a-2bae-46d6-915b-4eebd8d3a7fb"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45838,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "scraper",
          "3d accessories",
          "accessories",
          "BAMBU",
          "bambu accessories",
          "bambu lab",
          "BamBulab",
          "tools",
          "tools 3d print",
          "tool",
          "Tool",
          "3D",
          "3d",
          "spatula",
          "bed accessory"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "JC Designs",
          "creatorUrl": "https://makerworld.com/en/@jc_designs",
          "designTitle": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
          "makerworldUrl": "https://makerworld.com/en/models/1794940-ultra-sharp-bambu-bed-scraper-v2-multicolor",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5553d841-0d1a-4c9b-a91a-2942a38bd935",
        "slug": "moon-lamp-for-led-lamp-001-hires-nosupports-731351",
        "name": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/62387578-7cd7-4679-b046-bca1dbc286cd"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45197,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "ledlamp",
          "lamp",
          "moon",
          "led",
          "lampshade",
          "litophane",
          "lithophane",
          "led lamp 001",
          "nasa",
          "astronomy"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "LeHa Design",
          "creatorUrl": "https://makerworld.com/en/@lehadesign",
          "designTitle": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
          "makerworldUrl": "https://makerworld.com/en/models/731351-moon-lamp-for-led-lamp-001-hires-nosupports",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "c4d47fd4-3856-4d56-b4e7-a96511364b7f",
        "slug": "hydrobowl-smart-fruit-veggie-washer-1507073",
        "name": "HydroBowl – Smart Fruit & Veggie Washer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/a851d7f2-d1ed-4726-a1dc-7cbdb721f16d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45032,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "tool",
          "sink",
          "wash",
          "clean",
          "rinse",
          "bowl",
          "fruit",
          "vegetable",
          "water",
          "flow",
          "swirl",
          "vortex",
          "spin",
          "filter"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "kennyklak",
          "creatorUrl": "https://makerworld.com/en/@kennyklak",
          "designTitle": "HydroBowl – Smart Fruit & Veggie Washer",
          "makerworldUrl": "https://makerworld.com/en/models/1507073-hydrobowl-smart-fruit-veggie-washer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7cb8ecb1-b51c-4421-86d4-4b1b6081458c",
        "slug": "portachiavi-nome-parametrico-personalizzabile-1467612",
        "name": "Portachiavi Nome Parametrico Personalizzabile",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/afe5f6db-7c18-4a18-8bc0-4e5414aebd65"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 44637,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "nome",
          "nome 3d",
          "nome in 3d",
          "nome in codice",
          "name",
          "name 3d",
          "name art",
          "keychain",
          "keychain 2d",
          "keychain 3d",
          "keychain 3d print",
          "keychain accesories",
          "keichain",
          "portachiavi",
          "portachiavi parametrico"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Stampa 3D AV Studio",
          "creatorUrl": "https://makerworld.com/en/@stampa3dAVstudi",
          "designTitle": "Portachiavi Nome Parametrico Personalizzabile",
          "makerworldUrl": "https://makerworld.com/en/models/1467612-customizable-parametric-name-keychain",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      }
    ],
    "bestsellers": [
      {
        "id": "4b0fd767-eefd-4e68-b80d-37982333cd9e",
        "slug": "infinity-cube-fidget-toy-1572338",
        "name": "Infinity Cube Fidget Toy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/7087d428-3c30-4a25-8db0-5bacba94dc0d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 141740,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "infinity cube",
          "fidget toy",
          "fidget cube",
          "cube",
          "3d printed toy",
          "desk toy",
          "stress relief",
          "gadget",
          "3d printable",
          "3d print",
          "puzzle toy",
          "hand toy",
          "beweglicher wrfel",
          "anti stress",
          "fidget"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "samtig_Stahl",
          "creatorUrl": "https://makerworld.com/en/@samtig_Stahl",
          "designTitle": "Infinity Cube Fidget Toy",
          "makerworldUrl": "https://makerworld.com/en/models/1572338-infinity-cube-fidget-toy",
          "licenseType": "BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7a86f039-7216-444a-867b-f0a666c907a1",
        "slug": "original-3d-benchy-1123776",
        "name": "Original 3D Benchy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/79cc6b96-3c50-4062-b192-8c492698653d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 137956,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "benchy",
          "originalbenchy",
          "original benchy",
          "test",
          "test benchy",
          "3d benchy",
          "free bency",
          "bench mark",
          "p1s",
          "h2c",
          "h2d",
          "a1m",
          "A1",
          "p2s",
          "h2s"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3D Print Concepts",
          "creatorUrl": "https://makerworld.com/en/@3DPrintConcepts",
          "designTitle": "Original 3D Benchy",
          "makerworldUrl": "https://makerworld.com/en/models/1123776-original-3d-benchy",
          "licenseType": "CC0",
          "attributionRequired": false,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5c4b5ebf-602f-4b73-8098-91829175c71b",
        "slug": "aquavortex-veggie-berry-washer-strainer-1520536",
        "name": "AquaVortex Veggie & Berry Washer & Strainer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/a44700de-285f-4076-bf60-dab83212ffec"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 67616,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "vegetable",
          "strainer",
          "fruit",
          "fruits",
          "fruits and vegetables",
          "veggie",
          "aquavortex",
          "kitchen 3d",
          "kitchen 3d print",
          "House",
          "house accessories",
          "cooking",
          "cooking accessories",
          "home"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Giskard Reventlov",
          "creatorUrl": "https://makerworld.com/en/@GiskardReventlo",
          "designTitle": "AquaVortex Veggie & Berry Washer & Strainer",
          "makerworldUrl": "https://makerworld.com/en/models/1520536-aquavortex-vegetable-and-berry-washer-and-strainer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "715ad65c-e456-4ddd-9a35-ebcd014e60e1",
        "slug": "christmas-tree-minimalistic-decor-no-supports-art-3338545",
        "name": "Christmas Tree Minimalistic Decor No Supports Art",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/9d94f43d-8f60-42e3-ac96-f4e3149bc5a8"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 50088,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "Christmas",
          "Christmas\\",
          "christmas",
          "Art",
          "art",
          "art 20",
          "&amp;#39;decor",
          "decor",
          "decoration",
          "decoration 2026",
          "pumpkin",
          "autumn",
          "deer",
          "japandi",
          "3D"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "NowCraft3D",
          "creatorUrl": "https://makerworld.com/en/@NowCraft3D",
          "designTitle": "Christmas Tree Minimalistic Decor No Supports Art",
          "makerworldUrl": "https://makerworld.com/en/models/3338545-christmas-tree-minimalistic-decor-no-supports-art",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "6a0f671d-c934-407f-bf5a-3ce223c0e01f",
        "slug": "ultra-sharp-bambu-bed-scraper-v2-multicolor-1794940",
        "name": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/007afd6a-2bae-46d6-915b-4eebd8d3a7fb"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45838,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "scraper",
          "3d accessories",
          "accessories",
          "BAMBU",
          "bambu accessories",
          "bambu lab",
          "BamBulab",
          "tools",
          "tools 3d print",
          "tool",
          "Tool",
          "3D",
          "3d",
          "spatula",
          "bed accessory"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "JC Designs",
          "creatorUrl": "https://makerworld.com/en/@jc_designs",
          "designTitle": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
          "makerworldUrl": "https://makerworld.com/en/models/1794940-ultra-sharp-bambu-bed-scraper-v2-multicolor",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5553d841-0d1a-4c9b-a91a-2942a38bd935",
        "slug": "moon-lamp-for-led-lamp-001-hires-nosupports-731351",
        "name": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/62387578-7cd7-4679-b046-bca1dbc286cd"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45197,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "ledlamp",
          "lamp",
          "moon",
          "led",
          "lampshade",
          "litophane",
          "lithophane",
          "led lamp 001",
          "nasa",
          "astronomy"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "LeHa Design",
          "creatorUrl": "https://makerworld.com/en/@lehadesign",
          "designTitle": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
          "makerworldUrl": "https://makerworld.com/en/models/731351-moon-lamp-for-led-lamp-001-hires-nosupports",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "c4d47fd4-3856-4d56-b4e7-a96511364b7f",
        "slug": "hydrobowl-smart-fruit-veggie-washer-1507073",
        "name": "HydroBowl – Smart Fruit & Veggie Washer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/a851d7f2-d1ed-4726-a1dc-7cbdb721f16d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45032,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "tool",
          "sink",
          "wash",
          "clean",
          "rinse",
          "bowl",
          "fruit",
          "vegetable",
          "water",
          "flow",
          "swirl",
          "vortex",
          "spin",
          "filter"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "kennyklak",
          "creatorUrl": "https://makerworld.com/en/@kennyklak",
          "designTitle": "HydroBowl – Smart Fruit & Veggie Washer",
          "makerworldUrl": "https://makerworld.com/en/models/1507073-hydrobowl-smart-fruit-veggie-washer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7cb8ecb1-b51c-4421-86d4-4b1b6081458c",
        "slug": "portachiavi-nome-parametrico-personalizzabile-1467612",
        "name": "Portachiavi Nome Parametrico Personalizzabile",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/afe5f6db-7c18-4a18-8bc0-4e5414aebd65"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 44637,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "nome",
          "nome 3d",
          "nome in 3d",
          "nome in codice",
          "name",
          "name 3d",
          "name art",
          "keychain",
          "keychain 2d",
          "keychain 3d",
          "keychain 3d print",
          "keychain accesories",
          "keichain",
          "portachiavi",
          "portachiavi parametrico"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Stampa 3D AV Studio",
          "creatorUrl": "https://makerworld.com/en/@stampa3dAVstudi",
          "designTitle": "Portachiavi Nome Parametrico Personalizzabile",
          "makerworldUrl": "https://makerworld.com/en/models/1467612-customizable-parametric-name-keychain",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      }
    ],
    "newArrivals": [
      {
        "id": "dd69f158-4baf-421d-9a36-d7850ef1d178",
        "slug": "rugged-drawer-system-gridfinity-organizer-810461",
        "name": "Rugged Drawer System - Gridfinity Organizer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "categoryId": "desk-accessories",
        "categoryName": "Desk Accessories",
        "images": [
          "/api/v1/media/06bd8ea7-728b-4e65-9070-d919312de3ab"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 23625,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "drawers",
          "drawer",
          "rugged",
          "rugged organizer",
          "gridfinity",
          "storage",
          "stackable",
          "k2",
          "tool drawer",
          "nozzle drawer",
          "nozzel holder",
          "modular",
          "craft",
          "beads",
          "sewing"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "K2_Kevin",
          "creatorUrl": "https://makerworld.com/en/@K2_Kevin",
          "designTitle": "Rugged Drawer System - Gridfinity Organizer",
          "makerworldUrl": "https://makerworld.com/en/models/810461-rugged-drawer-system-gridfinity-organizer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "754a5939-75a0-43c4-8b9c-5828ffe4b416",
        "slug": "basket-configurator-1752285",
        "name": "Basket Configurator",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "categoryId": "desk-accessories",
        "categoryName": "Desk Accessories",
        "images": [
          "/api/v1/media/b915694d-0bd4-44ed-afae-9e612cc0c994"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 11367,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "basket",
          "storage",
          "box",
          "custom",
          "parametric",
          "line",
          "pattern",
          "modern",
          "sleek",
          "elegant",
          "simple",
          "design",
          "organizer",
          "kiste",
          "functional"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "piodeer",
          "creatorUrl": "https://makerworld.com/en/@piodeer",
          "designTitle": "Basket Configurator",
          "makerworldUrl": "https://makerworld.com/en/models/1752285-basket-configurator",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "07dd7a8f-dbbe-4413-b94d-701498f6b427",
        "slug": "stackable-desktop-organizer-clean-modular-2734467",
        "name": "Stackable Desktop Organizer – clean & modular",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "categoryId": "desk-accessories",
        "categoryName": "Desk Accessories",
        "images": [
          "/api/v1/media/e6f0f8d9-e3f1-4724-9e5b-6ce9b432d4b5"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 5264,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "organizer",
          "desk organizer",
          "organiser",
          "drawer",
          "office",
          "desktop",
          "desk",
          "stackable",
          "modular",
          "stylish",
          "minimalist",
          "scandinavian",
          "deskorganizer",
          "office acccessories",
          "janberrydesign"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "JANBERRY DESIGN",
          "creatorUrl": "https://makerworld.com/en/@janberrydesign",
          "designTitle": "Stackable Desktop Organizer – clean & modular",
          "makerworldUrl": "https://makerworld.com/en/models/2734467-stackable-desktop-organizer-clean-modular",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "19d4f676-8d72-4303-9f3a-da7eb03c7f9f",
        "slug": "sliding-lid-storage-box-organizer-ribbed-design-2115383",
        "name": "Sliding Lid Storage Box – Organizer Ribbed Design",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/da227b9a-9712-43a4-9444-d78f9e901c78"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 7970,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "storage box",
          "sliding lid",
          "organizer",
          "minimalist",
          "desk organizer",
          "storage",
          "Box",
          "3d print",
          "home organization",
          "cad design",
          "cad boost",
          "workshop",
          "toys",
          "organization",
          "smart box"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "CADBoost",
          "creatorUrl": "https://makerworld.com/en/@cadbooststudio",
          "designTitle": "Sliding Lid Storage Box – Organizer Ribbed Design",
          "makerworldUrl": "https://makerworld.com/en/models/2115383-sliding-lid-storage-box-organizer-ribbed-design",
          "licenseType": "MakerWorld Exclusive License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "be1518dc-0314-4661-a620-2e139b66f4d4",
        "slug": "ikea-skadis-desk-table-mount-stand-clamp-2780289",
        "name": "IKEA SKADIS Desk / Table Mount Stand Clamp",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/534fbf19-7222-4054-9229-b692ae97bdd5"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 2563,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "IKEA",
          "SKADIS",
          "table",
          "mount",
          "table mount",
          "clamp",
          "skadis",
          "screw",
          "LACK",
          "organizer",
          "pegboard",
          "desk",
          "workbench",
          "Stand",
          "stand"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "dan_g0h",
          "creatorUrl": "https://makerworld.com/en/@dan_g0h",
          "designTitle": "IKEA SKADIS Desk / Table Mount Stand Clamp",
          "makerworldUrl": "https://makerworld.com/en/models/2780289-ikea-skadis-desk-table-mount-stand-clamp",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "a008ded6-62fd-437b-b0ab-1489dab9e1d0",
        "slug": "lovely-heart-shaped-makeup-desk-organizer-2233514",
        "name": "Lovely Heart-Shaped Makeup & Desk Organizer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/976375fb-002a-4218-a9cb-9d8a2c40648c"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 11917,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "heart",
          "heart 3d",
          "heart organizer",
          "makeup organizer",
          "makeup",
          "makeup accessories",
          "makeup accessories caddy",
          "makeup accessory",
          "makeup applicator caddy",
          "cosmetic",
          "cosmetic brush holder",
          "brush holder",
          "desk orgainzer",
          "pen holder",
          "pen organizer"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3d.tresd",
          "creatorUrl": "https://makerworld.com/en/@3d.tresd",
          "designTitle": "Lovely Heart-Shaped Makeup & Desk Organizer",
          "makerworldUrl": "https://makerworld.com/en/models/2233514-lovely-heart-shaped-makeup-desk-organizer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7c073d61-21b4-4cd5-866d-51ca08361432",
        "slug": "nordic-ribbed-multi-organizer-3109968",
        "name": "Nordic ribbed multi-organizer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Keychains. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Keychains. Precision studio finish.",
        "categoryId": "keychains",
        "categoryName": "Keychains",
        "images": [
          "/api/v1/media/0a2bf31b-9081-4077-aec9-7b02132bb78e"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 2943,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "organic aesthetic",
          "organic",
          "organization",
          "nordic aesthetic",
          "nordic",
          "organizzazione",
          "ribbed",
          "hair accesory organizer",
          "make up box",
          "scandi decor",
          "bathroom",
          "bath organizer",
          "Holder",
          "hair",
          "ribbed design"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Nordly Studio",
          "creatorUrl": "https://makerworld.com/en/@vale426",
          "designTitle": "Nordic ribbed multi-organizer",
          "makerworldUrl": "https://makerworld.com/en/models/3109968-nordic-ribbed-multi-organizer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "10a953ec-8653-4f76-8b4b-fe5cef139afb",
        "slug": "large-desktop-organizer-spiral-design-3167026",
        "name": "Large Desktop Organizer - Spiral Design",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "categoryId": "desk-accessories",
        "categoryName": "Desk Accessories",
        "images": [
          "/api/v1/media/29baeb99-86e7-43d9-bc0c-586aae0471c9"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 3151,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "desk organizer",
          "organizer",
          "office organizer",
          "pen organizer",
          "pencil organizer",
          "pens organizer",
          "pencils",
          "pens",
          "marker organizer",
          "marker holder",
          "pen holder",
          "pencil holder",
          "3d printed pencil holder",
          "3d printed pen holder",
          "pen cup"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "big_buss",
          "creatorUrl": "https://makerworld.com/en/@user_1942328144",
          "designTitle": "Large Desktop Organizer - Spiral Design",
          "makerworldUrl": "https://makerworld.com/en/models/3167026-large-desktop-organizer-spiral-design",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      }
    ],
    "personalized": [],
    "under500": [
      {
        "id": "51e9a853-cee3-40c9-94ff-5f0b817613ee",
        "slug": "mini-angel-figurine-for-christmas-tree-40min-print-2083789",
        "name": "Mini Angel Figurine for Christmas Tree 40min print",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 4 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 4 g studio build.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/fc299c7d-9d10-46a3-a6fd-15bed8b3a937"
        ],
        "originalPrice": 30,
        "price": 20,
        "pricePerGramInr": 5,
        "weightGrams": 4,
        "heightMm": 35,
        "nozzleDiameterMm": 0.4,
        "layerHeightMm": 0.14,
        "dimensionsText": "35 mm height",
        "discountPercent": 33,
        "rating": 4.75,
        "reviewCount": 0,
        "externalPrintsCount": 0,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "5g",
          "15g",
          "25g",
          "50g",
          "60g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "ornament",
          "xmas",
          "Christmas",
          "angel",
          "fastprint",
          "NOAMS",
          "decor",
          "christmas tree",
          "MINI",
          "hanging",
          "tree ornament",
          "tree"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "35 mm height",
          "weight": "4 g",
          "layerResolution": "0.4 mm nozzle • 0.14 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 0.7 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "ORI_3D",
          "creatorUrl": "https://makerworld.com/en/@ORI09",
          "designTitle": "Mini Angel Figurine for Christmas Tree 40min print",
          "makerworldUrl": "https://makerworld.com/en/models/2083789-mini-angel-figurine-for-christmas-tree-40min-print",
          "licenseType": "BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "494746ae-2e2c-4306-af52-caede4a6bc6d",
        "slug": "customizable-moon-lamp-with-photo-457912",
        "name": "Customizable moon lamp with photo",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/749b1bb0-35f1-450a-a85d-0dd4b93efce4"
        ],
        "originalPrice": 80,
        "price": 65,
        "pricePerGramInr": 5,
        "weightGrams": 13,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 19,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 148,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "13g",
          "23g",
          "33g",
          "50g",
          "60g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "light",
          "lamp",
          "led",
          "youtube",
          "robot",
          "diy",
          "supportless",
          "customizable",
          "arduino",
          "easy",
          "moon",
          "custom",
          "nice",
          "night",
          "project"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "13 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 1.1 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3Daromeo",
          "creatorUrl": "https://makerworld.com/en/@3Daromeo",
          "designTitle": "Customizable moon lamp with photo",
          "makerworldUrl": "https://makerworld.com/en/models/457912-customizable-moon-lamp-with-photo",
          "licenseType": "CC0",
          "attributionRequired": false,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "8cfb5c09-b1a0-4084-8dfc-5aa2ac9f1d35",
        "slug": "modern-black-cat-figurine-art-1438238",
        "name": "Modern Black Cat Figurine Art",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 21 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 21 g studio build.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/05345620-655a-4d32-88d4-45de11eda675"
        ],
        "originalPrice": 130,
        "price": 105,
        "pricePerGramInr": 5,
        "weightGrams": 21,
        "heightMm": 175,
        "nozzleDiameterMm": 0.4,
        "layerHeightMm": 0.2,
        "dimensionsText": "175 mm height",
        "discountPercent": 19,
        "rating": 4.95,
        "reviewCount": 0,
        "externalPrintsCount": 0,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "21g",
          "22g",
          "31g",
          "41g",
          "50g",
          "60g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 450,
        "deliveryDays": "3–5 business days",
        "tags": [
          "wall",
          "cat",
          "figurine",
          "design",
          "art",
          "cute",
          "figure",
          "gift",
          "model",
          "fun",
          "easy",
          "keychain",
          "modern",
          "sweet",
          "kitty"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "175 mm height",
          "weight": "21 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 1.3 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Vaughn",
          "creatorUrl": "https://makerworld.com/en/@VaughnWhitney",
          "designTitle": "Modern Black Cat Figurine Art",
          "makerworldUrl": "https://makerworld.com/en/models/1438238-modern-black-cat-figurine-art",
          "licenseType": "BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "103e357f-d50f-431a-924b-aeb55d1127d0",
        "slug": "cute-mini-capybara-1087902",
        "name": "Cute mini capybara",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/36039a40-aba1-41a8-bea2-8a04845cb623"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 27116,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cute",
          "mini",
          "capybara",
          "keychain"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute mini capybara",
          "makerworldUrl": "https://makerworld.com/en/models/1087902-cute-mini-capybara",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "937a0092-de23-4ad9-961c-d12a884fb8aa",
        "slug": "cute-mini-cat-kitten-1675119",
        "name": "Cute Mini Cat (Kitten)",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/09fe1d4f-5a61-4d85-8800-334296ef02ef"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 23765,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cat",
          "kitten",
          "cute",
          "gift",
          "keychain",
          "decor"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute Mini Cat (Kitten)",
          "makerworldUrl": "https://makerworld.com/en/models/1675119-cute-mini-cat-kitten",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "09d83b45-0e86-493f-8c73-6e79cb81c5b2",
        "slug": "cute-mini-horse-1428319",
        "name": "Cute mini Horse",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/10ab3d1a-e597-4f9f-a04f-96decc36c2b1"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 9740,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cute",
          "mini",
          "horse",
          "keychain",
          "decor"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute mini Horse",
          "makerworldUrl": "https://makerworld.com/en/models/1428319-cute-mini-horse",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "ba130038-23d2-427e-ae9a-f651f13c7dad",
        "slug": "cute-mini-axolotl-1671375",
        "name": "Cute mini Axolotl",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/3d4aa312-9826-4c5d-a15b-ecc15c6461c8"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 9536,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cute",
          "gift",
          "mini",
          "axolotl",
          "animal",
          "keychain",
          "decor"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute mini Axolotl",
          "makerworldUrl": "https://makerworld.com/en/models/1671375-cute-mini-axolotl",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "354b288a-d5f5-4dfa-aab1-2faf70958df4",
        "slug": "batman-sitting-on-ledge-figure-arkham-knight-2765603",
        "name": "Batman Sitting on Ledge Figure | Arkham Knight",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/636912d3-99bf-4a5d-83ef-08bf6a150d69"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 9292,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "batman",
          "arkham",
          "arkham knight",
          "gotham",
          "mini",
          "figurine",
          "figure",
          "shelf",
          "desk 40mm",
          "deko"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "shredderrich",
          "creatorUrl": "https://makerworld.com/en/@shredderrich",
          "designTitle": "Batman Sitting on Ledge Figure | Arkham Knight",
          "makerworldUrl": "https://makerworld.com/en/models/2765603-batman-sitting-on-ledge-figure-arkham-knight",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      }
    ]
  },
  "explore": {
    "items": [
      {
        "id": "a5de144b-ad72-4ba1-8127-f0575fc94713",
        "slug": "mini-balloon-dog-figurine-1041731",
        "name": "Mini Balloon Dog Figurine",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/6323a321-c2cd-4efa-b694-8d62d0703ec6"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 44084,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "animal",
          "animal 3d",
          "balloon",
          "decor",
          "decor 2025",
          "decoration",
          "desk",
          "gift",
          "figurine",
          "sculpture",
          "mini",
          "tiny",
          "miniature",
          "cute",
          "fun"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Sar.ila",
          "creatorUrl": "https://makerworld.com/en/@sar.ila",
          "designTitle": "Mini Balloon Dog Figurine",
          "makerworldUrl": "https://makerworld.com/en/models/1041731-mini-balloon-dog-figurine",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "31f41976-213b-4d80-8d7c-4a46dc3b108f",
        "slug": "sleeping-baby-dragon-2790106",
        "name": "Sleeping Baby Dragon",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/d668ca23-171c-4616-a347-c3d16092c3cc"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 24811,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "Standard",
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 400,
        "deliveryDays": "3–5 business days",
        "tags": [
          "Dragon",
          "dragons",
          "fantasy",
          "creature",
          "Figurine",
          "sculpture",
          "bezel",
          "monitor",
          "screen",
          "accessory",
          "sitter",
          "cute",
          "sleeping",
          "decorative"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "BluB",
          "creatorUrl": "https://makerworld.com/en/@BluB",
          "designTitle": "Sleeping Baby Dragon",
          "makerworldUrl": "https://makerworld.com/en/models/2790106-sleeping-baby-dragon",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "25584d59-8723-4591-acd4-21b34d480655",
        "slug": "mini-banana-buddy-1124459",
        "name": "Mini Banana Buddy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/465c0144-d24d-4fe2-a2c7-0e70c51d6858"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 22404,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "mini",
          "micro",
          "tiny",
          "banana",
          "figure",
          "figurine",
          "statue",
          "buddy",
          "cute",
          "desk",
          "companion",
          "character",
          "fast",
          "quick",
          "small"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "fifindr",
          "creatorUrl": "https://makerworld.com/en/@fifindr",
          "designTitle": "Mini Banana Buddy",
          "makerworldUrl": "https://makerworld.com/en/models/1124459-mini-banana-buddy",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "a8c305bc-371a-4d8f-a00e-d3baee0ad587",
        "slug": "flexi-gecko-2416763",
        "name": "Flexi Gecko",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/bfbc0c58-7d87-4190-9b42-8c64dcc4981e"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 20564,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "gecko",
          "articulated",
          "articulated 2d",
          "animal",
          "animal 2025",
          "animal 2d",
          "animal 2d art",
          "Flexi",
          "flexi",
          "flex",
          "articulate",
          "tiny",
          "gecko 3d print",
          "gecko accessories",
          "animal 2026"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "FMCraft",
          "creatorUrl": "https://makerworld.com/en/@Felipe2812",
          "designTitle": "Flexi Gecko",
          "makerworldUrl": "https://makerworld.com/en/models/2416763-flexi-gecko",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "fc37c78e-7a18-470f-a09b-e2ae6a2d4704",
        "slug": "dummy13-x-stormtrooper-945841",
        "name": "Dummy13 X StormTrooper",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/2de34621-3aca-4585-854e-acc392a8ad2f"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 17867,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "star wars",
          "stormtrooper",
          "DUMMY 13",
          "figurine",
          "personnage",
          "ACTION",
          "jouet",
          "science fiction",
          "sci fi",
          "film",
          "movie",
          "action figure",
          "dark vador",
          "empire",
          "mechant"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "TroisCentTrenteTrois",
          "creatorUrl": "https://makerworld.com/en/@TCTT",
          "designTitle": "Dummy13 X StormTrooper",
          "makerworldUrl": "https://makerworld.com/en/models/945841-dummy13-x-stormtrooper",
          "licenseType": "BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "f5d16099-798f-4f64-b1b2-18c5128e429d",
        "slug": "star-wars-at-at-articulated-model-1373758",
        "name": "Star Wars AT-AT Articulated Model",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/46d20bf9-ac08-4cc6-ba2c-b88aacb02ce0"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 13457,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "star wars",
          "at at",
          "at at walker",
          "atatwalker",
          "atat",
          "at-at",
          "at-at walker",
          "kit card",
          "kitcard",
          "kit card 3d printed",
          "kit card 3d printing",
          "articulate",
          "articulating",
          "articulated"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Liroy",
          "creatorUrl": "https://makerworld.com/en/@LiroyMW",
          "designTitle": "Star Wars AT-AT Articulated Model",
          "makerworldUrl": "https://makerworld.com/en/models/1373758-star-wars-at-at-articulated-model",
          "licenseType": "BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "4b0fd767-eefd-4e68-b80d-37982333cd9e",
        "slug": "infinity-cube-fidget-toy-1572338",
        "name": "Infinity Cube Fidget Toy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/7087d428-3c30-4a25-8db0-5bacba94dc0d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 141740,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "infinity cube",
          "fidget toy",
          "fidget cube",
          "cube",
          "3d printed toy",
          "desk toy",
          "stress relief",
          "gadget",
          "3d printable",
          "3d print",
          "puzzle toy",
          "hand toy",
          "beweglicher wrfel",
          "anti stress",
          "fidget"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "samtig_Stahl",
          "creatorUrl": "https://makerworld.com/en/@samtig_Stahl",
          "designTitle": "Infinity Cube Fidget Toy",
          "makerworldUrl": "https://makerworld.com/en/models/1572338-infinity-cube-fidget-toy",
          "licenseType": "BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "7a86f039-7216-444a-867b-f0a666c907a1",
        "slug": "original-3d-benchy-1123776",
        "name": "Original 3D Benchy",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/79cc6b96-3c50-4062-b192-8c492698653d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 137956,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "benchy",
          "originalbenchy",
          "original benchy",
          "test",
          "test benchy",
          "3d benchy",
          "free bency",
          "bench mark",
          "p1s",
          "h2c",
          "h2d",
          "a1m",
          "A1",
          "p2s",
          "h2s"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3D Print Concepts",
          "creatorUrl": "https://makerworld.com/en/@3DPrintConcepts",
          "designTitle": "Original 3D Benchy",
          "makerworldUrl": "https://makerworld.com/en/models/1123776-original-3d-benchy",
          "licenseType": "CC0",
          "attributionRequired": false,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5c4b5ebf-602f-4b73-8098-91829175c71b",
        "slug": "aquavortex-veggie-berry-washer-strainer-1520536",
        "name": "AquaVortex Veggie & Berry Washer & Strainer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/a44700de-285f-4076-bf60-dab83212ffec"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 67616,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "vegetable",
          "strainer",
          "fruit",
          "fruits",
          "fruits and vegetables",
          "veggie",
          "aquavortex",
          "kitchen 3d",
          "kitchen 3d print",
          "House",
          "house accessories",
          "cooking",
          "cooking accessories",
          "home"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Giskard Reventlov",
          "creatorUrl": "https://makerworld.com/en/@GiskardReventlo",
          "designTitle": "AquaVortex Veggie & Berry Washer & Strainer",
          "makerworldUrl": "https://makerworld.com/en/models/1520536-aquavortex-vegetable-and-berry-washer-and-strainer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "715ad65c-e456-4ddd-9a35-ebcd014e60e1",
        "slug": "christmas-tree-minimalistic-decor-no-supports-art-3338545",
        "name": "Christmas Tree Minimalistic Decor No Supports Art",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/9d94f43d-8f60-42e3-ac96-f4e3149bc5a8"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 50088,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "Christmas",
          "Christmas\\",
          "christmas",
          "Art",
          "art",
          "art 20",
          "&amp;#39;decor",
          "decor",
          "decoration",
          "decoration 2026",
          "pumpkin",
          "autumn",
          "deer",
          "japandi",
          "3D"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "NowCraft3D",
          "creatorUrl": "https://makerworld.com/en/@NowCraft3D",
          "designTitle": "Christmas Tree Minimalistic Decor No Supports Art",
          "makerworldUrl": "https://makerworld.com/en/models/3338545-christmas-tree-minimalistic-decor-no-supports-art",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "6a0f671d-c934-407f-bf5a-3ce223c0e01f",
        "slug": "ultra-sharp-bambu-bed-scraper-v2-multicolor-1794940",
        "name": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/007afd6a-2bae-46d6-915b-4eebd8d3a7fb"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45838,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "scraper",
          "3d accessories",
          "accessories",
          "BAMBU",
          "bambu accessories",
          "bambu lab",
          "BamBulab",
          "tools",
          "tools 3d print",
          "tool",
          "Tool",
          "3D",
          "3d",
          "spatula",
          "bed accessory"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "JC Designs",
          "creatorUrl": "https://makerworld.com/en/@jc_designs",
          "designTitle": "Ultra sharp Bambu Bed Scraper v2 (+ Multicolor)",
          "makerworldUrl": "https://makerworld.com/en/models/1794940-ultra-sharp-bambu-bed-scraper-v2-multicolor",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5553d841-0d1a-4c9b-a91a-2942a38bd935",
        "slug": "moon-lamp-for-led-lamp-001-hires-nosupports-731351",
        "name": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Lamps & Lighting. Precision studio finish.",
        "categoryId": "lamps-lighting",
        "categoryName": "Lamps & Lighting",
        "images": [
          "/api/v1/media/62387578-7cd7-4679-b046-bca1dbc286cd"
        ],
        "originalPrice": 1220,
        "price": 950,
        "pricePerGramInr": 5,
        "weightGrams": 190,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 22,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45197,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "130g",
          "160g",
          "190g",
          "240g",
          "290g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "ledlamp",
          "lamp",
          "moon",
          "led",
          "lampshade",
          "litophane",
          "lithophane",
          "led lamp 001",
          "nasa",
          "astronomy"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "190 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "LeHa Design",
          "creatorUrl": "https://makerworld.com/en/@lehadesign",
          "designTitle": "Moon Lamp for LED Lamp 001 [HiRes] [noSupports]",
          "makerworldUrl": "https://makerworld.com/en/models/731351-moon-lamp-for-led-lamp-001-hires-nosupports",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "c4d47fd4-3856-4d56-b4e7-a96511364b7f",
        "slug": "hydrobowl-smart-fruit-veggie-washer-1507073",
        "name": "HydroBowl – Smart Fruit & Veggie Washer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/a851d7f2-d1ed-4726-a1dc-7cbdb721f16d"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 45032,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "kitchen",
          "tool",
          "sink",
          "wash",
          "clean",
          "rinse",
          "bowl",
          "fruit",
          "vegetable",
          "water",
          "flow",
          "swirl",
          "vortex",
          "spin",
          "filter"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "kennyklak",
          "creatorUrl": "https://makerworld.com/en/@kennyklak",
          "designTitle": "HydroBowl – Smart Fruit & Veggie Washer",
          "makerworldUrl": "https://makerworld.com/en/models/1507073-hydrobowl-smart-fruit-veggie-washer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "4a557603-247a-4795-9da9-a3dbf490bb15",
        "slug": "christmas-tree-minimalistic-japandi-decor-3176140",
        "name": "Christmas Tree Minimalistic Japandi Decor",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/dbe4f8f2-05a5-48ac-a0d0-a8e61faad0a1"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 41743,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "Christmas",
          "tree",
          "garden",
          "Art",
          "art",
          "'decor",
          "decor",
          "decoration",
          "pumpkin",
          "autumn",
          "deer",
          "japandi",
          "3D",
          "3dprint",
          "print"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "NowCraft3D",
          "creatorUrl": "https://makerworld.com/en/@NowCraft3D",
          "designTitle": "Christmas Tree Minimalistic Japandi Decor",
          "makerworldUrl": "https://makerworld.com/en/models/3176140-christmas-tree-minimalistic-japandi-decor",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "37be64e9-7f5e-4310-b6eb-f90deb82d0da",
        "slug": "duck-10-min-test-print-1241797",
        "name": "DUCK 10 MIN TEST PRINT",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/99a76b2d-d3a3-4534-bf42-5be79659981e"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 40047,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "10",
          "10 min",
          "10 min print",
          "10 minutes",
          "test",
          "test 3d",
          "test 3d printer",
          "test 3dbenchy",
          "testprint",
          "testprint filament",
          "testprints",
          "quick",
          "quick 3d",
          "quick 3d art",
          "quick 3d print"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3DPrintingfun",
          "creatorUrl": "https://makerworld.com/en/@3DPrintingfun",
          "designTitle": "DUCK 10 MIN TEST PRINT",
          "makerworldUrl": "https://makerworld.com/en/models/1241797-duck-10-min-test-print",
          "licenseType": "BY-NC",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "3d89e831-7efd-4d4b-a08e-8452407dfdd9",
        "slug": "bambu-universal-toolbox-model-1892987",
        "name": "Bambu Universal Toolbox Model",
        "shortDescription": "Made-to-order PLA+ physical 3D print in More & Custom. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in More & Custom. Precision studio finish.",
        "categoryId": "architectural",
        "categoryName": "More & Custom",
        "images": [
          "/api/v1/media/9d746e55-e70f-4597-8533-45accb59990f"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 35313,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "tool",
          "tool 3d print",
          "Tool"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Bambu Lab",
          "creatorUrl": "https://makerworld.com/en/@BambuLab",
          "designTitle": "Bambu Universal Toolbox Model",
          "makerworldUrl": "https://makerworld.com/en/models/1892987-bambu-universal-toolbox-model",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "5363cee5-f643-42a3-bac7-581a95f94f1a",
        "slug": "spiky-sensory-trigger-twisty-spiral-fidget-sphere-2433410",
        "name": "Spiky Sensory Trigger Twisty Spiral Fidget Sphere",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Toys. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Toys. Precision studio finish.",
        "categoryId": "toys",
        "categoryName": "Toys",
        "images": [
          "/api/v1/media/451d6016-6a6a-4004-9ced-66b1e3f2f631"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 32094,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "twist",
          "twist fidget",
          "twist fidget toy",
          "twist fidegt",
          "twisty",
          "twisty ball",
          "spiral",
          "spiral 3d print",
          "spiral ball",
          "Fidget",
          "fidget",
          "fidget 12",
          "fidget 2 click",
          "Spike",
          "spike"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3DMakerSpace",
          "creatorUrl": "https://makerworld.com/en/@3DMakerSpace",
          "designTitle": "Spiky Sensory Trigger Twisty Spiral Fidget Sphere",
          "makerworldUrl": "https://makerworld.com/en/models/2433410-spiky-sensory-trigger-twisty-spiral-fidget-sphere",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "b801829a-449c-4c83-893e-47a4681a0332",
        "slug": "customizable-name-keychain-1934276",
        "name": "Customizable Name keychain",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Keychains. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Keychains. Precision studio finish.",
        "categoryId": "keychains",
        "categoryName": "Keychains",
        "images": [
          "/api/v1/media/8ff0889f-74d6-400b-bda1-acc3f9c3e5ba"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 30182,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "name",
          "namekeychain",
          "customiazble"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Mia Germansen",
          "creatorUrl": "https://makerworld.com/en/@MiaGermansen",
          "designTitle": "Customizable Name keychain",
          "makerworldUrl": "https://makerworld.com/en/models/1934276-customizable-name-keychain",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "6712d1fc-bd1d-4314-9483-c36f820e752f",
        "slug": "bambulab-achsenreiniger-gewindespindel-reiniger-2703323",
        "name": "Bambulab Achsenreiniger & Gewindespindel Reiniger",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/6013183f-171e-437c-b615-979a6b7dc22e"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 29607,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "3d druck",
          "3D print",
          "3D printer",
          "BAMBU LAB",
          "BAMBULAB",
          "Bambu Lab",
          "bambu lab",
          "printer maintenance",
          "maintenace",
          "maintenace tools",
          "cleaner",
          "axis",
          "gewindespindel",
          "achsen",
          "achsenschmierung"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Raffi_8020",
          "creatorUrl": "https://makerworld.com/en/@user_330372171",
          "designTitle": "Bambulab Achsenreiniger & Gewindespindel Reiniger",
          "makerworldUrl": "https://makerworld.com/en/models/2703323-bambulab-axis-lead-screw-cleaner",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "23202c0a-6016-46f4-9bec-b2f24fbf47ad",
        "slug": "name-keychain-generator-no-ams-2115391",
        "name": "Name Keychain Generator [NO AMS]",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Home Decor. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Home Decor. Precision studio finish.",
        "categoryId": "home-decor",
        "categoryName": "Home Decor",
        "images": [
          "/api/v1/media/5f1d40ad-e7c4-44b9-9ee6-15274e035246"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 27387,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "keychain",
          "nametag",
          "name",
          "tag",
          "backpack",
          "school",
          "label",
          "gift",
          "personalized",
          "custom",
          "customizable",
          "text",
          "logo",
          "two color",
          "bag"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Pumpkin Studios",
          "creatorUrl": "https://makerworld.com/en/@PumpkinStudios",
          "designTitle": "Name Keychain Generator [NO AMS]",
          "makerworldUrl": "https://makerworld.com/en/models/2115391-name-keychain-generator-no-ams",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "103e357f-d50f-431a-924b-aeb55d1127d0",
        "slug": "cute-mini-capybara-1087902",
        "name": "Cute mini capybara",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/36039a40-aba1-41a8-bea2-8a04845cb623"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 27116,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cute",
          "mini",
          "capybara",
          "keychain"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute mini capybara",
          "makerworldUrl": "https://makerworld.com/en/models/1087902-cute-mini-capybara",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "9f6ef98e-c66a-45d9-ac61-2596ad8acaff",
        "slug": "achsen-reinigungstool-f-r-x2d-p1s-p2s-h2-serie-2263510",
        "name": "Achsen Reinigungstool für X2D, P1S, P2S, H2 Serie",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Precision studio finish.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/84638d88-7fbd-4e3c-8df0-3c3e053fc4e1"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 27049,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "p2s",
          "x-achse",
          "x",
          "achse",
          "reinigung",
          "wartung",
          "drucker",
          "4g",
          "filament",
          "no support",
          "easy to print",
          "3d-drucker",
          "X1C",
          "P1S",
          "h2s"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Standard Print Profile Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "practical3D",
          "creatorUrl": "https://makerworld.com/en/@practical3D",
          "designTitle": "Achsen Reinigungstool für X2D, P1S, P2S, H2 Serie",
          "makerworldUrl": "https://makerworld.com/en/models/2263510-axis-cleaning-tool-for-x2d-p1s-p2s-h2-series",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "937a0092-de23-4ad9-961c-d12a884fb8aa",
        "slug": "cute-mini-cat-kitten-1675119",
        "name": "Cute Mini Cat (Kitten)",
        "shortDescription": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "description": "Made-to-order Tough Resin physical 3D print in Miniatures. Precision studio finish.",
        "categoryId": "miniatures",
        "categoryName": "Miniatures",
        "images": [
          "/api/v1/media/09fe1d4f-5a61-4d85-8800-334296ef02ef"
        ],
        "originalPrice": 280,
        "price": 225,
        "pricePerGramInr": 5,
        "weightGrams": 45,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 23765,
        "compatibleMaterials": [
          "Tough Resin"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "45g",
          "50g",
          "55g",
          "60g",
          "65g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "Tough Resin",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "cat",
          "kitten",
          "cute",
          "gift",
          "keychain",
          "decor"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "Tough Resin",
          "dimensions": "Standard Print Profile Scale",
          "weight": "45 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "3dPrintInPlace",
          "creatorUrl": "https://makerworld.com/en/@3dPrintInPlace",
          "designTitle": "Cute Mini Cat (Kitten)",
          "makerworldUrl": "https://makerworld.com/en/models/1675119-cute-mini-cat-kitten",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      },
      {
        "id": "dd69f158-4baf-421d-9a36-d7850ef1d178",
        "slug": "rugged-drawer-system-gridfinity-organizer-810461",
        "name": "Rugged Drawer System - Gridfinity Organizer",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "description": "Made-to-order PLA+ physical 3D print in Desk Accessories. Precision studio finish.",
        "categoryId": "desk-accessories",
        "categoryName": "Desk Accessories",
        "images": [
          "/api/v1/media/06bd8ea7-728b-4e65-9070-d919312de3ab"
        ],
        "originalPrice": 560,
        "price": 450,
        "pricePerGramInr": 5,
        "weightGrams": 90,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": null,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 0,
        "reviewCount": 0,
        "externalPrintsCount": 23625,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": true,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "60g",
          "80g",
          "90g",
          "110g",
          "140g"
        ],
        "colors": [
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
          },
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Metallic Gold",
            "hex": "#C69A3B"
          }
        ],
        "material": "PLA+",
        "customizable": false,
        "inStock": true,
        "stockCount": 375,
        "deliveryDays": "3–5 business days",
        "tags": [
          "drawers",
          "drawer",
          "rugged",
          "rugged organizer",
          "gridfinity",
          "storage",
          "stackable",
          "k2",
          "tool drawer",
          "nozzle drawer",
          "nozzel holder",
          "modular",
          "craft",
          "beads",
          "sewing"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals",
          "under-500"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "1:1 Exact Functional Print Scale",
          "weight": "90 g",
          "layerResolution": "0.4 mm nozzle • 0.2 mm layer",
          "finish": "Hand-checked Satin / Matte Finish",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "K2_Kevin",
          "creatorUrl": "https://makerworld.com/en/@K2_Kevin",
          "designTitle": "Rugged Drawer System - Gridfinity Organizer",
          "makerworldUrl": "https://makerworld.com/en/models/810461-rugged-drawer-system-gridfinity-organizer",
          "licenseType": "Standard Digital File License",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": true
        }
      }
    ],
    "total": 221,
    "page": 1,
    "totalPages": 10,
    "hasMore": true
  }
};

export const BOOTSTRAP_CATEGORIES: Category[] = BOOTSTRAP_HOME_DATA.categories;
