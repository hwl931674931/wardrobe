/**
 * 新手引导状态工具（纯前端，无后端依赖）。
 *
 * 引导状态挂在 app.globalData.state.onboarding，经 store 持久化到本地。
 * 四个步骤跨 3 个页面（首页 / 我的 / 衣橱），通过读同一个 state 判断各自该展示第几步。
 */

// 步骤定义：{ step, page, target }
const ONBOARDING_STEPS = [
  { step: 0, page: "home", target: "scene" },
  { step: 1, page: "profile", target: "bodyProfile" },
  { step: 2, page: "wardrobe", target: "addItem" },
  { step: 3, page: "home", target: "heroRecommendation" }
];

const DEFAULT_ONBOARDING = {
  active: false,
  step: 0,
  currentPage: "home",
  completedAt: ""
};

function normalizeOnboarding(value) {
  const source = value && typeof value === "object" ? value : {};
  const hasActive = typeof source.active === "boolean";
  return {
    active: hasActive ? source.active : DEFAULT_ONBOARDING.active,
    step: Number.isFinite(Number(source.step)) ? Number(source.step) : DEFAULT_ONBOARDING.step,
    currentPage: String(source.currentPage || "home").trim() || "home",
    completedAt: String(source.completedAt || "").trim()
  };
}

function isOnboardingActive(state) {
  const onboarding = normalizeOnboarding(state && state.onboarding);
  return onboarding.active && !onboarding.completedAt;
}

function getOnboardingStep(state) {
  const onboarding = normalizeOnboarding(state && state.onboarding);
  return onboarding.step;
}

function getStepConfig(step) {
  return ONBOARDING_STEPS.find((item) => item.step === step) || ONBOARDING_STEPS[0];
}

/**
 * 判断当前页面是否应该展示第 step 步的浮层。
 */
function shouldShowStep(state, page) {
  if (!isOnboardingActive(state)) {
    return false;
  }
  const step = getOnboardingStep(state);
  const config = getStepConfig(step);
  return config.page === page;
}

/**
 * 推进到下一步。返回下一步配置（供「下一步」按钮决定跳转/文案）。
 */
function advanceStep(state) {
  const onboarding = normalizeOnboarding(state && state.onboarding);
  const nextStep = onboarding.step + 1;
  if (nextStep >= ONBOARDING_STEPS.length) {
    return {
      onboarding: Object.assign({}, onboarding, {
        active: false,
        step: ONBOARDING_STEPS.length - 1,
        completedAt: new Date().toISOString()
      }),
      config: null,
      finished: true
    };
  }

  const config = getStepConfig(nextStep);
  return {
    onboarding: Object.assign({}, onboarding, {
      step: nextStep,
      currentPage: config.page
    }),
    config,
    finished: false
  };
}

function skipOnboarding(state) {
  const onboarding = normalizeOnboarding(state && state.onboarding);
  return Object.assign({}, onboarding, {
    active: false,
    completedAt: new Date().toISOString()
  });
}

function startOnboarding(state) {
  const onboarding = normalizeOnboarding(state && state.onboarding);
  return Object.assign({}, onboarding, {
    active: true,
    step: 0,
    currentPage: "home",
    completedAt: ""
  });
}

module.exports = {
  ONBOARDING_STEPS,
  DEFAULT_ONBOARDING,
  normalizeOnboarding,
  isOnboardingActive,
  getOnboardingStep,
  getStepConfig,
  shouldShowStep,
  advanceStep,
  skipOnboarding,
  startOnboarding
};
