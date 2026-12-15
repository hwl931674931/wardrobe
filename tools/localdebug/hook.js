"use strict";

// 模块加载挂钩：拦截云函数里的 require("wx-server-sdk")，替换成本地 mock。
// 这样真实云函数的 index.js 不用改一行，就能在本机原样运行（本地调试）。

const Module = require("module");
const { buildCloudMock } = require("./wx-mock");

let installed = false;

function installWxServerSdkMock(config) {
  if (installed) {
    return installed;
  }
  const mock = buildCloudMock(config);
  const originalLoad = Module._load;

  Module._load = function (request, parent, isMain) {
    if (request === "wx-server-sdk") {
      return mock.cloud;
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  installed = mock;
  return mock;
}

module.exports = { installWxServerSdkMock };
