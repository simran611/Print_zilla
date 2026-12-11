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
      "image": "/images/products/dragon-figurine.jpg",
      "itemCount": 906,
      "featured": true
    },
    {
      "id": "lamps-lighting",
      "slug": "lamps-lighting",
      "name": "Lamps & Lighting",
      "description": "Warm architectural Voronoi, moon & ambient lamps",
      "image": "/images/products/voronoi-lamp.jpg",
      "itemCount": 168,
      "featured": true
    },
    {
      "id": "anime-figures",
      "slug": "anime-figures",
      "name": "Anime & Action Figures",
      "description": "Poseable action figures, anime collectibles, mecha & cosplay props",
      "image": "/images/products/dragon-figurine-alt.jpg",
      "itemCount": 1054,
      "featured": true
    },
    {
      "id": "portraits",
      "slug": "portraits",
      "name": "Portraits",
      "description": "Backlit custom 3D lithophanes & relief busts",
      "image": "/images/products/lithophane-portrait.jpg",
      "itemCount": 14,
      "featured": true
    },
    {
      "id": "miniatures",
      "slug": "miniatures",
      "name": "Miniatures",
      "description": "Ultra-high-resolution 8K resin tabletop & display pieces",
      "image": "/images/products/miniature-knight.jpg",
      "itemCount": 89,
      "featured": true
    },
    {
      "id": "home-decor",
      "slug": "home-decor",
      "name": "Home Decor",
      "description": "Sculptural spiral vases, wall geometry & planters",
      "image": "/images/products/geometric-vase.jpg",
      "itemCount": 80,
      "featured": true
    },
    {
      "id": "keychains",
      "slug": "keychains",
      "name": "Keychains",
      "description": "Articulated pocket collectibles & custom name tags",
      "image": "/images/products/dragon-keychain.jpg",
      "itemCount": 59,
      "featured": true
    },
    {
      "id": "desk-accessories",
      "slug": "desk-accessories",
      "name": "Desk Accessories",
      "description": "Modular organizers, headphone stands & cable docks",
      "image": "/images/products/desk-organizer.jpg",
      "itemCount": 79,
      "featured": true
    },
    {
      "id": "toys",
      "slug": "toys",
      "name": "Toys",
      "description": "Precision flexi-prints, puzzle cubes & kinetic gear toys",
      "image": "/images/products/kinetic-cube.jpg",
      "itemCount": 27,
      "featured": true
    },
    {
      "id": "animals",
      "slug": "animals",
      "name": "Animals",
      "description": "Articulated wildlife & faceted geometric creatures",
      "image": "/images/products/articulated-wolf.jpg",
      "itemCount": 30,
      "featured": true
    },
    {
      "id": "couple-gifts",
      "slug": "couple-gifts",
      "name": "Couple Gifts",
      "description": "Minimalist embrace sculptures & keepsake frames",
      "image": "/images/products/couple-sculpture.jpg",
      "itemCount": 2,
      "featured": true
    },
    {
      "id": "personalized-gifts",
      "slug": "personalized-gifts",
      "name": "Personalized Gifts",
      "description": "Engraved monograms, custom dates & bespoke keepsakes",
      "image": "/images/products/monogram-frame.jpg",
      "itemCount": 5,
      "featured": true
    },
    {
      "id": "architectural",
      "slug": "architectural",
      "name": "More & Custom",
      "description": "Architectural scale models, prototypes & bespoke editions",
      "image": "/images/products/architectural-model.jpg",
      "itemCount": 138,
      "featured": true
    }
  ],
  "sections": {
    "trending": [],
    "bestsellers": [
      {
        "id": "99afadfe-e7df-453d-bfe2-ad8c5c1c9f59",
        "slug": "dummy-13-version-1-0-pr-981111",
        "name": "Dummy 13 - version 1.0!",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/667b2075-6a4b-4d59-a5e0-de15560bf416",
          "/api/v1/media/a68485e2-8143-4601-9212-402cc4250964"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 242150,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "lucky13",
          "dummy13"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "Dummy 13 - version 1.0!",
          "makerworldUrl": "https://www.printables.com/model/981111-dummy-13-version-10",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "fb173e85-ec34-47f0-bd96-415c2c282ce1",
        "slug": "dummy-13-printable-jointed-figure-beta-files-pr-593185",
        "name": "DUMMY 13 Printable Jointed Figure (BETA FILES)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/99da6e50-d375-4b29-8170-16ac69a437ee",
          "/api/v1/media/9defd053-8a02-4f5a-adbf-0b70471a644d"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 168821,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "toy",
          "figure",
          "articulated",
          "snapfit",
          "poseable",
          "actionfigure",
          "lucky13"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "DUMMY 13 Printable Jointed Figure (BETA FILES)",
          "makerworldUrl": "https://www.printables.com/model/593185-dummy-13-printable-jointed-figure-beta-files",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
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
      }
    ],
    "newArrivals": [],
    "personalized": [],
    "under500": []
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
        "id": "99afadfe-e7df-453d-bfe2-ad8c5c1c9f59",
        "slug": "dummy-13-version-1-0-pr-981111",
        "name": "Dummy 13 - version 1.0!",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/667b2075-6a4b-4d59-a5e0-de15560bf416",
          "/api/v1/media/a68485e2-8143-4601-9212-402cc4250964"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 242150,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "lucky13",
          "dummy13"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "Dummy 13 - version 1.0!",
          "makerworldUrl": "https://www.printables.com/model/981111-dummy-13-version-10",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "fb173e85-ec34-47f0-bd96-415c2c282ce1",
        "slug": "dummy-13-printable-jointed-figure-beta-files-pr-593185",
        "name": "DUMMY 13 Printable Jointed Figure (BETA FILES)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/99da6e50-d375-4b29-8170-16ac69a437ee",
          "/api/v1/media/9defd053-8a02-4f5a-adbf-0b70471a644d"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 168821,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "toy",
          "figure",
          "articulated",
          "snapfit",
          "poseable",
          "actionfigure",
          "lucky13"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "DUMMY 13 Printable Jointed Figure (BETA FILES)",
          "makerworldUrl": "https://www.printables.com/model/593185-dummy-13-printable-jointed-figure-beta-files",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "67ade70b-bcdf-4d16-8c1d-513ebf1cbf49",
        "slug": "lucky-13-printable-jointed-figure-pr-148367",
        "name": "LUCKY 13 Printable Jointed Figure",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/255b33a8-116c-4bd6-91c5-f8699432d176",
          "/api/v1/media/7f54a83d-3df5-45dc-8755-5f3168cdf047"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 130062,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "toy",
          "display",
          "modular",
          "figure",
          "articulated",
          "customizable",
          "snapfit",
          "poseable",
          "actionfigure",
          "balljoint",
          "jointed"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "LUCKY 13 Printable Jointed Figure",
          "makerworldUrl": "https://www.printables.com/model/148367-lucky-13-printable-jointed-figure",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "c54866a2-cddb-47c6-98ef-80256033c3d8",
        "slug": "design-moon-lamp-pr-23859",
        "name": "Design Moon Lamp",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 110 g studio build.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/fe4dc572-e162-4ecf-8f69-fef79099a033",
          "/api/v1/media/97eed647-cd08-4697-ab14-e51a1b3d1e0c"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 119837,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "prusa",
          "decoration",
          "light",
          "lamp",
          "functional",
          "lithophane",
          "present",
          "design",
          "birthdaypresent",
          "christmaspresent",
          "gift",
          "prusamk3",
          "fusion360",
          "engineering",
          "3dprintable"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Frank Deschner",
          "creatorUrl": "https://www.printables.com/@FrankDeschner",
          "designTitle": "Design Moon Lamp",
          "makerworldUrl": "https://www.printables.com/model/23859-design-moon-lamp",
          "licenseType": "CC-BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "324caff6-0fe7-412f-b758-b04d0d608616",
        "slug": "articulated-night-spirit-dragon-pr-413203",
        "name": "Articulated Night Spirit (Dragon)",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/3120f2bd-3200-40ed-974d-cd76e8277305",
          "/api/v1/media/780d6021-f744-45d1-b576-2e80b7a641db"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 95348,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "dragon",
          "articulated",
          "animals",
          "remix"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "AKinferno",
          "creatorUrl": "https://www.printables.com/@AKinferno",
          "designTitle": "Articulated Night Spirit (Dragon)",
          "makerworldUrl": "https://www.printables.com/model/413203-articulated-night-spirit-dragon",
          "licenseType": "CC-BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "54a2397f-e2d1-4a61-91b0-21ea545932a7",
        "slug": "articulated-spirit-dragon-dragon-no-support-easy-output-print-at-once-pr-210311",
        "name": "Articulated Spirit Dragon_ Dragon_No Support_Easy Output_Print at once",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/6fce95c1-77fa-4192-956d-2dbb91f0deab",
          "/api/v1/media/e5c70d39-422c-47ca-9283-8809ce001f80"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 82003,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "dragon",
          "articulated",
          "flexible"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "sunset3d",
          "creatorUrl": "https://www.printables.com/@sunset",
          "designTitle": "Articulated Spirit Dragon_ Dragon_No Support_Easy Output_Print at once",
          "makerworldUrl": "https://www.printables.com/model/210311-articulated-spirit-dragon_-dragon_no-support_easy-",
          "licenseType": "CC-BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "7be2e1a3-a113-47d1-8f6b-414383e99d97",
        "slug": "mini-13-printable-jointed-figure-pr-422353",
        "name": "MINI 13 Printable Jointed Figure",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/c20aa01a-47e7-4385-b680-55f3e877e7d7",
          "/api/v1/media/3863d8f3-9e28-4fb1-9813-19efa2de2a67"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 68861,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "toy",
          "display",
          "modular",
          "figure",
          "articulated",
          "customizable",
          "snapfit",
          "poseable",
          "actionfigure",
          "balljoint",
          "jointed"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "soozafone",
          "creatorUrl": "https://www.printables.com/@soozafone",
          "designTitle": "MINI 13 Printable Jointed Figure",
          "makerworldUrl": "https://www.printables.com/model/422353-mini-13-printable-jointed-figure",
          "licenseType": "CC-BY",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "9fd4ebcc-687e-458f-8002-43d95049ccd0",
        "slug": "star-wars-b1-battle-droid-2-0-kit-card-pr-525673",
        "name": "Star Wars B1 Battle Droid 2.0 Kit Card",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/bcbc2ffa-fe16-4aff-a95d-d12cd816d521",
          "/api/v1/media/421660f9-c0e6-4059-b3d6-0a129c639192"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 56941,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "starwars",
          "robot",
          "gift",
          "rodgers",
          "contest",
          "nosupport",
          "actionfigure",
          "droid",
          "droids",
          "battledroid",
          "kitcard"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Willi",
          "creatorUrl": "https://www.printables.com/@Willi",
          "designTitle": "Star Wars B1 Battle Droid 2.0 Kit Card",
          "makerworldUrl": "https://www.printables.com/model/525673-star-wars-b1-battle-droid-20-kit-card",
          "licenseType": "CC-BY-NC-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "3573efb3-70d3-4555-b10b-afc26867e5e0",
        "slug": "print-in-place-and-articulated-f14-jet-fighter-with-improved-wingdesign-pr-77500",
        "name": "Print-in-place and articulated F14 Jet Fighter with Improved Wingdesign",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Figurines. Approx. 110 g studio build.",
        "categoryId": "figurines",
        "categoryName": "Figurines",
        "images": [
          "/api/v1/media/0a0ab9d4-8498-46b8-bbdf-1b6e8ec53a64",
          "/api/v1/media/299b3d57-b49a-4041-b7b5-f43754548930"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 50462,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
        ],
        "colors": [
          {
            "name": "Pearl White",
            "hex": "#F4F4F0"
          },
          {
            "name": "Obsidian Black",
            "hex": "#18181B"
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
          "printinplace",
          "f14",
          "topgun"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "agepbiz",
          "creatorUrl": "https://www.printables.com/@agepbiz",
          "designTitle": "Print-in-place and articulated F14 Jet Fighter with Improved Wingdesign",
          "makerworldUrl": "https://www.printables.com/model/77500-print-in-place-and-articulated-f14-jet-fighter-wit",
          "licenseType": "CC-BY-NC-ND",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "569c204a-edbe-48b6-b556-a4644eae6269",
        "slug": "articulated-whale-shark-pr-507275",
        "name": "Articulated Whale Shark",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/61f11de8-e5b4-4c3c-b318-40a618261603",
          "/api/v1/media/16e4bc8f-2554-45dd-8f14-cfa7ade12efd"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 113261,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "sea",
          "articulated",
          "flexible",
          "fish",
          "shark",
          "whale",
          "sealife"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "Jopek Design",
          "creatorUrl": "https://www.printables.com/@JD3D",
          "designTitle": "Articulated Whale Shark",
          "makerworldUrl": "https://www.printables.com/model/507275-articulated-whale-shark",
          "licenseType": "CC-BY-NC-ND",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
        }
      },
      {
        "id": "b121d22a-813b-4b86-b853-a46f51b64627",
        "slug": "articulated-bone-dragon-pr-538160",
        "name": "Articulated Bone Dragon",
        "shortDescription": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "description": "Made-to-order PLA+ physical 3D print in Anime & Action Figures. Approx. 110 g studio build.",
        "categoryId": "anime-figures",
        "categoryName": "Anime & Action Figures",
        "images": [
          "/api/v1/media/ff3b78a1-1053-497b-9c55-3647393bbf06",
          "/api/v1/media/2bdf4d37-7b62-4254-821e-e42706ea2e6f"
        ],
        "originalPrice": 690,
        "price": 550,
        "pricePerGramInr": 5,
        "weightGrams": 110,
        "heightMm": null,
        "nozzleDiameterMm": null,
        "layerHeightMm": 0.16,
        "dimensionsText": null,
        "discountPercent": 20,
        "rating": 4.8,
        "reviewCount": 0,
        "externalPrintsCount": 102232,
        "compatibleMaterials": [
          "PLA+"
        ],
        "isFunctionalFit": false,
        "badges": [
          "Bestseller",
          "New"
        ],
        "sizes": [
          "80g",
          "90g",
          "110g",
          "140g",
          "170g"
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
          "dragon",
          "snake",
          "flexible",
          "printinplace",
          "bone",
          "articluated"
        ],
        "sections": [
          "trending",
          "bestsellers",
          "new-arrivals"
        ],
        "specifications": {
          "material": "PLA+",
          "dimensions": "Printables 0.16mm Action Figure Profile",
          "weight": "110 g",
          "layerResolution": "0.16 mm layer height",
          "finish": "Hand-checked Satin / Matte Finish",
          "infill": "Est. 4 hrs print time",
          "origin": "Printed on demand in Print Zilla Studio"
        },
        "reviews": [],
        "attribution": {
          "creatorName": "kh4rj0",
          "creatorUrl": "https://www.printables.com/@kh4rj0",
          "designTitle": "Articulated Bone Dragon",
          "makerworldUrl": "https://www.printables.com/model/538160-articulated-bone-dragon",
          "licenseType": "CC-BY-SA",
          "attributionRequired": true,
          "isPhysicalPrint": true,
          "modificationsMade": false,
          "needsSpecReview": false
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
      }
    ],
    "total": 2651,
    "page": 1,
    "totalPages": 111,
    "hasMore": true
  }
};

export const BOOTSTRAP_CATEGORIES: Category[] = BOOTSTRAP_HOME_DATA.categories;
