const sceneFilterMap = {
  commute: "commute",
  date: "all",
  vacation: "all",
  sport: "all"
};

const DEFAULT_CLOUD_IMAGE_ROOT =
  "cloud://YOUR_ENV_ID.YOUR_BUCKET/default_images";

function defaultCloudImage(fileName) {
  return `${DEFAULT_CLOUD_IMAGE_ROOT}/${fileName}`;
}

const defaultCloudImages = {
  blackVelvetDress: defaultCloudImage("black-velvet-dress.jpg"),
  creamKnitCardigan: defaultCloudImage("cream-knit-cardigan.jpg"),
  freshOfficeLook: defaultCloudImage("fresh-office-look.jpg"),
  mintSuitSet: defaultCloudImage("mint-suit-set.jpg"),
  taupeMidiSkirt: defaultCloudImage("taupe-midi-skirt.jpg")
};

const LEGACY_DEFAULT_IMAGE_MAP = {
  "black-velvet-dress.jpg": defaultCloudImages.blackVelvetDress,
  "cream-knit-cardigan.jpg": defaultCloudImages.creamKnitCardigan,
  "fresh-office-look.jpg": defaultCloudImages.freshOfficeLook,
  "mint-suit-set.jpg": defaultCloudImages.mintSuitSet,
  "taupe-midi-skirt.jpg": defaultCloudImages.taupeMidiSkirt
};

function normalizeDefaultImageRef(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  if (text.indexOf("cloud://") === 0) {
    return text;
  }

  const normalizedPath = text.replace(/\\/g, "/").split("?")[0];
  const segments = normalizedPath.split("/").filter(Boolean);
  const fileName = segments.length ? segments[segments.length - 1] : "";

  return LEGACY_DEFAULT_IMAGE_MAP[fileName] || text;
}

function createSeedWardrobeItems() {
  return [
    {
      id: "wardrobe-sweater",
      category: "tops",
      kind: "Knitwear",
      title: "燕麦色羊绒针织衫",
      image: defaultCloudImages.creamKnitCardigan,
      brand: "COS",
      season: ["春", "秋", "冬"],
      occasions: ["通勤", "日常"],
      colors: ["燕麦", "米色"],
      styles: ["温柔法式", "极简通勤"],
      purchaseDate: "2025-10",
      purchasePrice: "699",
      wearCount: 8,
      isIdle: false,
      isForTransfer: false,
      createdAt: "2026-04-01T09:00:00.000Z",
      updatedAt: "2026-04-01T09:00:00.000Z"
    },
    {
      id: "wardrobe-shirt",
      category: "tops",
      kind: "Shirt",
      title: "白色廓形棉质衬衫",
      image: defaultCloudImages.freshOfficeLook,
      brand: "UNIQLO",
      season: ["春", "夏", "秋"],
      occasions: ["通勤", "约会"],
      colors: ["白色"],
      styles: ["极简通勤"],
      purchaseDate: "2025-08",
      purchasePrice: "199",
      wearCount: 5,
      isIdle: false,
      isForTransfer: false,
      createdAt: "2026-04-02T09:00:00.000Z",
      updatedAt: "2026-04-02T09:00:00.000Z"
    },
    {
      id: "wardrobe-jeans",
      category: "bottoms",
      kind: "Denim",
      title: "复古高腰直筒牛仔裤",
      image: defaultCloudImages.freshOfficeLook,
      brand: "Levi's",
      season: ["春", "秋", "冬"],
      occasions: ["通勤", "日常"],
      colors: ["牛仔蓝"],
      styles: ["极简通勤", "假日轻松"],
      purchaseDate: "2025-09",
      purchasePrice: "399",
      wearCount: 6,
      isIdle: false,
      isForTransfer: false,
      createdAt: "2026-04-03T09:00:00.000Z",
      updatedAt: "2026-04-03T09:00:00.000Z"
    },
    {
      id: "wardrobe-dress",
      category: "dresses",
      kind: "Dress",
      title: "丝绒晚间小黑裙",
      image: defaultCloudImages.blackVelvetDress,
      brand: "Self-Portrait",
      season: ["秋", "冬"],
      occasions: ["约会", "聚会"],
      colors: ["黑色"],
      styles: ["温柔法式"],
      purchaseDate: "2025-12",
      purchasePrice: "1099",
      wearCount: 2,
      isIdle: true,
      isForTransfer: false,
      createdAt: "2026-04-04T09:00:00.000Z",
      updatedAt: "2026-04-04T09:00:00.000Z"
    },
    {
      id: "wardrobe-coat",
      category: "outers",
      kind: "Coat",
      title: "经典半裙",
      image: defaultCloudImages.taupeMidiSkirt,
      brand: "Max Mara",
      season: ["秋", "冬"],
      occasions: ["通勤", "日常"],
      colors: ["驼色"],
      styles: ["极简通勤", "温柔法式"],
      purchaseDate: "2025-11",
      purchasePrice: "2899",
      wearCount: 4,
      isIdle: false,
      isForTransfer: false,
      createdAt: "2026-04-05T09:00:00.000Z",
      updatedAt: "2026-04-05T09:00:00.000Z"
    },
    {
      id: "wardrobe-sneakers",
      category: "outers",
      kind: "outers",
      title: "薄荷系西装",
      image: defaultCloudImages.mintSuitSet,
      brand: "adidas",
      season: ["四季"],
      occasions: ["日常", "运动", "通勤"],
      colors: ["白色"],
      styles: ["假日轻松"],
      purchaseDate: "2025-07",
      purchasePrice: "529",
      wearCount: 9,
      isIdle: false,
      isForTransfer: false,
      createdAt: "2026-04-06T09:00:00.000Z",
      updatedAt: "2026-04-06T09:00:00.000Z"
    }
  ];
}

const defaultState = {
  auth: {
    isLoggedIn: false,
    openId: "",
    unionId: "",
    loginAt: "",
    sessionValid: false
  },
  userProfile: {
    nickname: "微信用户",
    avatarUrl: "/images/illustrations/default-profile-avatar.svg",
    gender: "female",
    height: "",
    weight: "",
    styleTag: "温柔法式"
  },
  scene: "commute",
  selectedLook: "",
  selectedLooks: 0,
  looksCopied: 0,
  favorites: ["wardrobe-sweater", "wardrobe-coat"],
  max_cloth: 999,
  wardrobeItems: createSeedWardrobeItems(),
  onboarding: {
    active: false,
    step: 0,
    currentPage: "home",
    completedAt: ""
  },
  wardrobeCategory: "tops",
  ootdFilter: "all",
  ootdTab: "discover",
  aiOutfitMatches: [],
  aiOutfitMeta: {
    status: "idle",
    error: "",
    generatedAt: "",
    weather: "",
    temperature: "",
    city: "",
    scene: "commute",
    stylePref: ""
  },
  homeRecommendationMatches: [],
  homeRecommendationMeta: {
    status: "idle",
    error: "",
    generatedAt: "",
    weather: "",
    temperature: "",
    city: "",
    scene: "commute",
    stylePref: "",
    homeRecommendationKey: ""
  },
  aiRecommendationRecords: [],
  outfitRecords: [],
  followedOutfits: [],
  homeManualOutfitSelection: {},
  travelDay: "1",
  importedTravelLook: "",
  pendingTravelLookImport: null,
  travelPlanTargetId: "",
  travelPlansCache: [],
  packing: {
    toiletries: true,
    sunscreen: true,
    documents: false
  },
  preferences: {
    style: "温柔法式",
    temperature: "偏怕冷"
  }
};

const preferenceOptions = {
  style: [
    "温柔法式",
    "极简通勤",
    "假日轻松",
    "休闲韩系",
    "文艺日系",
    "新中式雅",
    "复古港风"
  ],
  temperature: ["偏怕冷", "适中", "偏耐热"]
};

const homeScenes = {
  commute: {
    id: "commute",
    label: "通勤",
    widgetTitle: "今日穿搭灵感",
    widgetCopy: "降温时选针织开衫搭配半裙，保暖也适合通勤。",
    heroTop: defaultCloudImages.creamKnitCardigan,
    heroBottom: defaultCloudImages.taupeMidiSkirt,
    heroDescription: "针织开衫叠搭半裙，层次轻盈，整天都能穿得体面。",
    cta: "今天就穿这套",
    route: "/pages/inspiration/index",
    lookName: "通勤针织套装",
    options: [
      { image: defaultCloudImages.freshOfficeLook, title: "清爽职场搭配" },
      { image: defaultCloudImages.mintSuitSet, title: "薄荷系西装" },
      { image: defaultCloudImages.blackVelvetDress, title: "晚间切换小黑裙" }
    ]
  },
  date: {
    id: "date",
    label: "轻松",
    widgetTitle: "轻松穿搭建议",
    widgetCopy: "保持柔和配色和舒适版型，整天活动都更自在。",
    heroTop: defaultCloudImages.blackVelvetDress,
    heroBottom: defaultCloudImages.creamKnitCardigan,
    heroDescription: "用小黑裙搭一件软糯开衫，轻松但不随意，适合日常外出。",
    cta: "今天就穿这套",
    route: "/pages/inspiration/index",
    lookName: "轻松日常搭配",
    options: [
      { image: defaultCloudImages.blackVelvetDress, title: "低调智性黑裙" },
      { image: defaultCloudImages.freshOfficeLook, title: "白衬衫配裤装" },
      { image: defaultCloudImages.mintSuitSet, title: "温柔绿调外套" }
    ]
  },
  sport: {
    id: "sport",
    label: "运动",
    widgetTitle: "运动穿搭建议",
    widgetCopy: "以舒适为主，用牛仔和球鞋拉高实用度。",
    heroTop: defaultCloudImages.freshOfficeLook,
    heroBottom: defaultCloudImages.creamKnitCardigan,
    heroDescription: "休闲上衣和轻松裤装组合，适合散步、逛街或运动后的放松行程。",
    cta: "今天就穿这套",
    route: "/pages/inspiration/index",
    lookName: "松弛周末搭配",
    options: [
      { image: defaultCloudImages.creamKnitCardigan, title: "柔软针织上衣" },
      { image: defaultCloudImages.taupeMidiSkirt, title: "轻松下装思路" },
      { image: defaultCloudImages.freshOfficeLook, title: "舒适出行组合" }
    ]
  },
  vacation: {
    id: "vacation",
    label: "精致",
    widgetTitle: "精致穿搭建议",
    widgetCopy: "用利落轮廓和重点单品提高完成度，适合需要更有质感的场合。",
    heroTop: defaultCloudImages.mintSuitSet,
    heroBottom: defaultCloudImages.blackVelvetDress,
    heroDescription: "轻盈套装和裙装组合，保留精致感，也方便从白天切换到晚间。",
    cta: "今天就穿这套",
    route: "/pages/inspiration/index",
    lookName: "精致出门套装",
    options: [
      { image: defaultCloudImages.mintSuitSet, title: "利落套装质感" },
      { image: defaultCloudImages.blackVelvetDress, title: "轻盈连衣裙方案" },
      { image: defaultCloudImages.freshOfficeLook, title: "精致短装混搭" }
    ]
  }
};

const travelPlan = {
  title: "三亚 5 日游",
  duration: "11.15 - 11.20",
  weather: "28°C 晴空万里",
  weatherBadge: "Ongoing",
  days: [
    {
      id: "1",
      label: "Day 1",
      weather: "28°C 晴",
      title: "",
      image: "",
      outfitItemIds: []
    },
    {
      id: "2",
      label: "Day 2",
      weather: "27°C 多云",
      title: "",
      image: "",
      outfitItemIds: []
    },
    {
      id: "3",
      label: "Day 3",
      weather: "29°C 晴",
      title: "",
      image: "",
      outfitItemIds: []
    }
  ],
  packingItems: [
    { id: "toiletries", label: "护肤品分装瓶" },
    { id: "sunscreen", label: "防晒喷雾 SPF50+" },
    { id: "documents", label: "证件及充电宝" }
  ]
};

const wardrobeCategories = [
  { id: "tops", label: "上装", count: 0 },
  { id: "bottoms", label: "下装", count: 0 },
  { id: "dresses", label: "连衣裙", count: 0 },
  { id: "outers", label: "外套", count: 0 },
  { id: "shoes", label: "鞋包", count: 0 }
];

const wardrobeItems = createSeedWardrobeItems();

module.exports = {
  defaultState,
  defaultCloudImages,
  normalizeDefaultImageRef,
  homeScenes,
  sceneFilterMap,
  preferenceOptions,
  travelPlan,
  wardrobeCategories,
  wardrobeItems
};
