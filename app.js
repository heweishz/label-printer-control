/*
 * @Author: jianfanfan 1217572833@qq.com
 * @Date: 2023-12-29 09:18:41
 * @LastEditors: jianfanfan 1217572833@qq.com
 * @LastEditTime: 2024-01-03 11:49:48
 * @FilePath: \mini-program-websdk\app.js
 * @Description: 这是默认设置,请设置`customMade`, 打开koroFileHeader查看配置 进行设置: https://github.com/OBKoro1/koro1FileHeader/wiki/%E9%85%8D%E7%BD%AE
 */
// app.js
App({
  onLaunch() {
    // 展示本地存储能力
    const logs = wx.getStorageSync("logs") || [];
    logs.unshift(Date.now());
    wx.setStorageSync("logs", logs);

    // 登录
    wx.login({
      success: (res) => {
        // 发送 res.code 到后台换取 openId, sessionKey, unionId
      },
    });

    // 初始化蓝牙状态管理器
    this.initBluetoothStateManager();
  },

  globalData: {
    userInfo: null,
    eventBus: new Map(),
    // 蓝牙状态管理器
    bluetoothState: {
      connectionStatus: false,
      blename: "",
      deviceId: "",
      lastConnectedDevice: null,
      knownDevices: [],
    },
  },

  // 初始化蓝牙状态管理器
  initBluetoothStateManager() {
    console.log("初始化全局蓝牙状态管理器");

    // 从本地存储恢复状态
    try {
      const lastDevice = wx.getStorageSync("lastConnectedDevice");
      if (lastDevice) {
        this.globalData.bluetoothState.lastConnectedDevice = lastDevice;
        this.globalData.bluetoothState.blename = lastDevice.blename || "";
        this.globalData.bluetoothState.deviceId = lastDevice.deviceId || "";
      }

      const knownDevices = wx.getStorageSync("knownDevices");
      if (knownDevices && Array.isArray(knownDevices)) {
        this.globalData.bluetoothState.knownDevices = knownDevices;
      }
    } catch (e) {
      console.error("恢复蓝牙状态失败:", e);
    }
  },

  // 蓝牙状态管理方法
  bluetoothManager: {
    // 更新连接状态
    updateConnectionStatus(status, device = null) {
      const app = getApp();
      app.globalData.bluetoothState.connectionStatus = status;

      if (device) {
        app.globalData.bluetoothState.blename =
          device.blename || device.name || "";
        app.globalData.bluetoothState.deviceId = device.deviceId || "";
        app.globalData.bluetoothState.lastConnectedDevice = device;

        // 保存到本地存储
        try {
          wx.setStorageSync("lastConnectedDevice", device);
        } catch (e) {
          console.error("保存设备信息失败:", e);
        }
      } else if (!status) {
        // 断开连接时清空设备信息
        app.globalData.bluetoothState.blename = "";
        app.globalData.bluetoothState.deviceId = "";
      }

      // 通知所有页面状态变化
      this.notifyStateChange();
    },

    // 获取当前连接状态
    getConnectionStatus() {
      const app = getApp();
      return app.globalData.bluetoothState;
    },

    // 检查连接是否有效
    async verifyConnection() {
      const app = getApp();
      const { deviceId } = app.globalData.bluetoothState;

      if (!deviceId) {
        this.updateConnectionStatus(false);
        return false;
      }

      return new Promise((resolve) => {
        wx.getBLEDeviceServices({
          deviceId,
          success: () => {
            this.updateConnectionStatus(true);
            resolve(true);
          },
          fail: () => {
            this.updateConnectionStatus(false);
            resolve(false);
          },
        });
      });
    },

    // 通知所有页面状态变化
    notifyStateChange() {
      const app = getApp();
      const pages = getCurrentPages();

      pages.forEach((page) => {
        if (
          page.onBluetoothStateChange &&
          typeof page.onBluetoothStateChange === "function"
        ) {
          page.onBluetoothStateChange(app.globalData.bluetoothState);
        }
      });
    },

    // 更新已知设备列表
    updateKnownDevices(devices) {
      const app = getApp();
      app.globalData.bluetoothState.knownDevices = devices;

      try {
        wx.setStorageSync("knownDevices", devices);
      } catch (e) {
        console.error("保存已知设备失败:", e);
      }
    },
  },
});
