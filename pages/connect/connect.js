/*
 * @Description: 蓝牙连接管理页面
 */
import CTPL from "../../web-CTPL-SDK/ctpl.js";

Page({
  /**
   * 页面的初始数据
   */
  data: {
    blueDeviceList: [], // 扫描到的蓝牙设备列表
    blueName: "", // 当前连接的蓝牙设备名称
    blueDeviceId: "", // 当前连接的蓝牙设备ID
    blueIndex: -1,
    connectionStatus: false, // 蓝牙连接状态
    autoConnecting: false, // 自动连接状态
    lastConnectedDevice: null, // 上次连接的设备信息
    knownDevices: [], // 已知设备列表
    scanning: false, // 扫描状态
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    console.log("蓝牙连接页面加载");

    // 从全局状态同步数据
    this.syncFromGlobalState();

    this.initializeKnownDevices();
    this.getLastConnectedDevice();

    // 监听蓝牙连接状态变化
    this.setupBluetoothConnectionListener();
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  async onReady() {
    try {
      await CTPL.init();
      console.log("CTPL 初始化成功");
      this.discoveryList();
    } catch (error) {
      console.error("CTPL 初始化失败:", error);
      wx.showToast({ title: "蓝牙初始化失败", icon: "error" });
    }
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    this.checkConnectionStatus();
  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {
    // 移除蓝牙连接状态监听
    wx.offBLEConnectionStateChange();
  },

  // 设置蓝牙连接状态监听
  setupBluetoothConnectionListener() {
    const $this = this;
    wx.onBLEConnectionStateChange(function (res) {
      console.log("蓝牙连接状态变化:", res);
      if (res.deviceId && res.deviceId !== $this.data.blueDeviceId) return;

      if (!res.connected) {
        // 设备已断开连接
        console.log("设备断开连接");

        // 使用全局状态管理器更新状态
        const app = getApp();
        app.bluetoothManager.updateConnectionStatus(false);

        $this.setData({
          blueName: "",
          blueDeviceId: "",
          connectionStatus: false,
        });
        wx.closeBluetoothAdapter();
      } else {
        // 设备已连接
        const app = getApp();
        const deviceInfo = {
          blename: $this.data.blueName,
          deviceId: $this.data.blueDeviceId,
          name: $this.data.blueName,
        };
        app.bluetoothManager.updateConnectionStatus(true, deviceInfo);

        $this.setData({
          connectionStatus: true,
        });
        // 保存连接设备信息
        $this.saveLastConnectedDevice(deviceInfo);
      }
    });
  },

  // 检查连接状态
  checkConnectionStatus() {
    const { blueDeviceId } = this.data;
    if (!blueDeviceId) return;

    wx.getBLEDeviceServices({
      deviceId: blueDeviceId,
      success: () => {
        this.setData({ connectionStatus: true });
      },
      fail: () => {
        this.setData({
          connectionStatus: false,
          blueName: "",
          blueDeviceId: "",
        });
      },
    });
  },

  // 初始化已知设备列表
  initializeKnownDevices() {
    try {
      const savedDevices = wx.getStorageSync("knownDevices");
      if (savedDevices && Array.isArray(savedDevices)) {
        this.setData({ knownDevices: savedDevices });
        return;
      }
    } catch (e) {
      console.error("读取已知设备失败:", e);
    }

    // 创建默认已知设备列表
    const defaultDevices = [
      {
        blename: "CT K31A 标签打印机",
        deviceId: "B510D6F5-C133-DA91-661A-3E4170D2128C",
        name: "CT K31A 标签打印机",
        rssi: -45,
        priority: 1,
        lastConnected: null,
      },
      {
        blename: "CT 备用打印机",
        deviceId: "simulated-device-id-001",
        name: "CT 备用打印机",
        rssi: -60,
        priority: 2,
        lastConnected: null,
      },
    ];

    this.setData({ knownDevices: defaultDevices });

    try {
      wx.setStorageSync("knownDevices", defaultDevices);
    } catch (e) {
      console.error("保存默认设备失败:", e);
    }
  },

  // 保存上次连接的设备
  saveLastConnectedDevice(device) {
    try {
      wx.setStorageSync("lastConnectedDevice", device);
      this.setData({ lastConnectedDevice: device });
      console.log("保存设备信息:", device);
    } catch (e) {
      console.error("保存设备失败:", e);
    }
  },

  // 获取上次连接的设备
  getLastConnectedDevice() {
    try {
      const device = wx.getStorageSync("lastConnectedDevice");
      if (device) {
        this.setData({ lastConnectedDevice: device });
        return device;
      }
    } catch (e) {
      console.error("获取上次连接设备失败:", e);
    }
    return null;
  },

  // 智能自动连接
  async smartAutoConnect() {
    if (this.data.connectionStatus || this.data.autoConnecting) {
      return; // 已经连接或正在连接中
    }

    console.log("开始智能自动连接");
    this.setData({ autoConnecting: true });

    try {
      await CTPL.init();

      // 首先尝试连接上次连接的设备
      const lastDevice = this.getLastConnectedDevice();
      if (lastDevice && lastDevice.deviceId) {
        console.log("尝试连接历史设备:", lastDevice);
        const success = await this.tryConnectDevice(lastDevice);
        if (success) return;
      }

      // 如果历史设备连接失败，尝试连接已知设备（按优先级和最后连接时间排序）
      const sortedDevices = this.data.knownDevices.sort((a, b) => {
        if (a.lastConnected && b.lastConnected) {
          return new Date(b.lastConnected) - new Date(a.lastConnected);
        }
        if (a.lastConnected) return -1;
        if (b.lastConnected) return 1;
        return a.priority - b.priority;
      });

      for (const device of sortedDevices) {
        console.log("尝试连接已知设备:", device);
        const success = await this.tryConnectDevice(device);
        if (success) return;
      }

      console.log("所有设备连接失败");
      wx.showToast({
        title: "未找到可用设备",
        icon: "none",
      });
    } catch (error) {
      console.error("自动连接失败:", error);
      wx.showToast({
        title: "自动连接失败",
        icon: "error",
      });
    } finally {
      this.setData({ autoConnecting: false });
    }
  },

  // 尝试连接设备
  async tryConnectDevice(device) {
    try {
      await this.connectToKnownDevice(device);
      this.updateDeviceLastConnected(device.deviceId);
      return true;
    } catch (error) {
      console.log(`连接设备 ${device.blename} 失败:`, error);
      return false;
    }
  },

  // 更新设备最后连接时间
  updateDeviceLastConnected(deviceId) {
    const devices = this.data.knownDevices.map((device) => {
      if (device.deviceId === deviceId) {
        return { ...device, lastConnected: new Date().toISOString() };
      }
      return device;
    });

    this.setData({ knownDevices: devices });

    try {
      wx.setStorageSync("knownDevices", devices);
    } catch (e) {
      console.error("更新设备连接时间失败:", e);
    }
  },

  // 连接到已知设备
  async connectToKnownDevice(device) {
    return new Promise((resolve, reject) => {
      CTPL.connect(
        device,
        (success) => {
          console.log("连接成功:", success);

          // 使用全局状态管理器更新状态
          const app = getApp();
          app.bluetoothManager.updateConnectionStatus(true, device);

          // 同步到本地状态
          this.setData({
            blueName: device.blename,
            blueDeviceId: device.deviceId,
            connectionStatus: true,
          });

          this.saveLastConnectedDevice(device);
          wx.showToast({
            title: `已连接 ${device.blename}`,
            icon: "success",
          });
          resolve(success);
        },
        (error) => {
          console.log("连接失败:", error);
          reject(error);
        }
      );
    });
  },

  // 连接到指定设备
  async connectToSpecificDevice(e) {
    const device = e.currentTarget.dataset.device;
    if (!device) return;

    console.log("手动连接指定设备:", device);
    wx.showLoading({ title: "连接中..." });

    try {
      await CTPL.init();
      await this.connectToKnownDevice(device);
      this.updateDeviceLastConnected(device.deviceId);
    } catch (error) {
      console.error("连接指定设备失败:", error);
      wx.showToast({
        title: "连接失败",
        icon: "error",
      });
    } finally {
      wx.hideLoading();
    }
  },

  // 断开连接
  disconnectDevice() {
    console.log("断开蓝牙连接");
    CTPL.disconnect();

    // 使用全局状态管理器更新状态
    const app = getApp();
    app.bluetoothManager.updateConnectionStatus(false);

    this.setData({
      blueName: "",
      blueDeviceId: "",
      connectionStatus: false,
    });
    wx.showToast({
      title: "已断开连接",
      icon: "success",
    });
  },

  // 扫描蓝牙设备
  async discoveryList() {
    const $this = this;
    this.setData({ scanning: true });

    try {
      CTPL.discovery(function (res) {
        $this.setData({
          blueDeviceList: $this.data.blueDeviceList.concat(res),
        });
      });
    } catch (error) {
      console.error("扫描设备失败:", error);
      wx.showToast({ title: "扫描失败", icon: "error" });
    } finally {
      this.setData({ scanning: false });
      wx.hideLoading();
    }
  },

  // 重新扫描
  rescan() {
    this.setData({
      blueDeviceList: [],
    });
    this.discoveryList();
  },

  // 连接扫描到的设备
  connect(event) {
    const $this = this;
    const { device, index } = event.currentTarget.dataset;

    wx.showLoading({ title: "连接中..." });

    CTPL.connect(
      device,
      function success(res) {
        // 使用全局状态管理器更新状态
        const app = getApp();
        const deviceInfo = {
          blename: device.name,
          deviceId: device.deviceId,
          name: device.name,
        };
        app.bluetoothManager.updateConnectionStatus(true, deviceInfo);

        $this.setData({
          blueName: device.name,
          blueDeviceId: device.deviceId,
          blueIndex: index,
          connectionStatus: true,
        });

        // 保存连接信息
        $this.saveLastConnectedDevice(deviceInfo);

        wx.hideLoading();
        wx.showToast({
          title: "连接成功",
          icon: "success",
        });

        // 返回主页面
        setTimeout(() => {
          wx.navigateBack();
        }, 1500);
      },
      function fail(err) {
        console.log("连接失败:", err);
        wx.hideLoading();
        wx.showToast({ title: "连接失败", icon: "error" });
      }
    );
  },

  // 返回主页面
  clickLeft() {
    wx.navigateBack();
  },

  // 从全局状态同步数据
  syncFromGlobalState() {
    const app = getApp();
    const globalState = app.globalData.bluetoothState;

    this.setData({
      connectionStatus: globalState.connectionStatus,
      blueName: globalState.blename,
      blueDeviceId: globalState.deviceId,
      lastConnectedDevice: globalState.lastConnectedDevice,
      knownDevices: globalState.knownDevices,
    });
  },

  // 蓝牙状态变化回调
  onBluetoothStateChange(state) {
    console.log("连接页面收到蓝牙状态变化:", state);
    this.setData({
      connectionStatus: state.connectionStatus,
      blueName: state.blename,
      blueDeviceId: state.deviceId,
      lastConnectedDevice: state.lastConnectedDevice,
      knownDevices: state.knownDevices,
    });
  },
});
