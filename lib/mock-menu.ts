export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  tag?: string;
  imgColors: [string, string];
};

export type MenuCategory = {
  id: string;
  name: string;
  tagline: string;
  theme: "light" | "parchment" | "dark";
  heroImgColors: [string, string];
  items: MenuItem[];
};

export type Restaurant = {
  slug: string;
  name: string;
  brandMark: string;
  navLinks: string[];
  categories: MenuCategory[];
};

export const MOCK_RESTAURANT: Restaurant = {
  slug: "maison",
  name: "Maison",
  brandMark: "◆ Maison",
  navLinks: ["Starters", "Mains", "Desserts", "Drinks", "Set menus"],
  categories: [
    {
      id: "starters",
      name: "Starters",
      tagline: "Light beginnings, bold flavours.",
      theme: "light",
      heroImgColors: ["#f9e4c8", "#f5b97e"],
      items: [
        {
          id: "burrata",
          name: "Burrata",
          description: "Heirloom tomato, basil oil, sea salt.",
          price: 14,
          tag: "Seasonal",
          imgColors: ["#fff8e1", "#f4d28a"],
        },
        {
          id: "tuna-tartare",
          name: "Tuna tartare",
          description: "Avocado, yuzu, sesame.",
          price: 18,
          imgColors: ["#fde2c8", "#e88a5a"],
        },
        {
          id: "wood-roasted-beets",
          name: "Wood-roasted beets",
          description: "Whipped feta, pistachio, mint.",
          price: 12,
          imgColors: ["#f4c0c8", "#a83a4a"],
        },
      ],
    },
    {
      id: "mains",
      name: "Mains",
      tagline: "Wood-fired. Simply perfect.",
      theme: "dark",
      heroImgColors: ["#3a2018", "#7a3a20"],
      items: [
        {
          id: "ribeye",
          name: "Ribeye",
          description: "30-day aged, bone marrow butter.",
          price: 42,
          tag: "Chef's pick",
          imgColors: ["#5a2a18", "#a04020"],
        },
        {
          id: "sea-bass",
          name: "Sea bass",
          description: "Fennel, olive, preserved lemon.",
          price: 32,
          imgColors: ["#e8e8d8", "#b8c0a8"],
        },
        {
          id: "pappardelle",
          name: "Pappardelle",
          description: "Slow-roasted lamb ragù, twelve hours.",
          price: 26,
          imgColors: ["#f9c784", "#e07040"],
        },
      ],
    },
    {
      id: "desserts",
      name: "Desserts",
      tagline: "Made fresh each morning.",
      theme: "parchment",
      heroImgColors: ["#fce4d8", "#d8a098"],
      items: [
        {
          id: "tiramisu",
          name: "Tiramisu",
          description: "Espresso, mascarpone, cocoa.",
          price: 11,
          imgColors: ["#e8c8a8", "#8a5028"],
        },
        {
          id: "lemon-tart",
          name: "Lemon tart",
          description: "Crème fraîche, candied zest.",
          price: 10,
          imgColors: ["#fff4c0", "#f0c850"],
        },
        {
          id: "chocolate-fondant",
          name: "Chocolate fondant",
          description: "Salted caramel, vanilla bean ice cream.",
          price: 12,
          tag: "House favourite",
          imgColors: ["#5a3020", "#2a1810"],
        },
      ],
    },
  ],
};
