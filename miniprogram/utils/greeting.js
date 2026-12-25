// Pure time-of-day greeting metadata helper extracted from pages/home.
"use strict";

function getGreetingMeta(hourOverride) {
  const hour = Number.isFinite(Number(hourOverride))
    ? Math.max(0, Math.min(23, Math.floor(Number(hourOverride))))
    : new Date().getHours();

  if (hour < 6) {
    return {
      greetingLabel: "夜深了，",
      greetingMoment: "夜色低徊",
      greetingIcon: "☾",
      greetingHint:
        "若还想为今夜留下一套搭配，不如选得舒展些，也保留一点从容的质感。"
    };
  }

  if (hour < 9) {
    return {
      greetingLabel: "早安，",
      greetingMoment: "晨光正好",
      greetingIcon: "☀",
      greetingHint:
        "先看一眼天气，再选一套简洁得体的搭配，让一天从容开场。"
    };
  }

  if (hour < 11) {
    return {
      greetingLabel: "上午好，",
      greetingMoment: "光线很柔",
      greetingIcon: "☀",
      greetingHint:
        "今天的行程，可以从一套有分寸感的穿搭开始，低调但足够出众。"
    };
  }

  if (hour < 14) {
    return {
      greetingLabel: "午安，",
      greetingMoment: "日色明亮",
      greetingIcon: "✦",
      greetingHint:
        "将节奏放稳，选一套轻盈利落的搭配，整个中午都会显得更从容。"
    };
  }

  if (hour < 17) {
    return {
      greetingLabel: "下午好，",
      greetingMoment: "光影流转",
      greetingIcon: "✦",
      greetingHint:
        "下半天也值得保持精致，一套有质感的搭配，会让你的气场更稳定。"
    };
  }

  if (hour < 19) {
    return {
      greetingLabel: "傍晚好，",
      greetingMoment: "夕色正浓",
      greetingIcon: "☀",
      greetingHint:
        "若稍后还要出门，不如选一套更有氛围感的搭配，让今天的收尾也足够精致。"
    };
  }

  if (hour < 23) {
    return {
      greetingLabel: "晚上好，",
      greetingMoment: "夜色渐深",
      greetingIcon: "☾",
      greetingHint:
        "收起白天的忙碌，换上一套松弛却不失质感的搭配，让状态自然慢下来。"
    };
  }

  return {
    greetingLabel: "晚安，",
    greetingMoment: "夜晚安宁",
    greetingIcon: "☾",
    greetingHint:
      "今天辛苦了，不如先把明天的穿搭灵感留下，明早会更从容，也更优雅些。"
  };
}

module.exports = {
  getGreetingMeta
};
