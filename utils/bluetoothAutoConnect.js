// bluetoothAutoConnect.js - 蓝牙自动连接模块
import CTPL from "../web-CTPL-SDK/ctpl.js";

/**
 * 蓝牙自动连接管理器
 */
class BluetoothAutoConnect {
  constructor() {
    this.isConnecting = false;
  }

  /**
   * 获取上次连接的设备
   */
  getLastConnectedDevice() {
    try {
      const device = wx.getStorageSync("lastConnectedDevice");
      if (device) {
        return device;
      }
    } catch (e) {
      console.error("获取上次连接设备失败:", e);
    }
    return null;
  }

  /**
   * 获取已知设备列表
   */
  getKnownDevices() {
    try {
      return wx.getStorageSync("knownDevices") || [];
    } catch (e) {
      console.error("获取已知设备列表失败:", e);
      return [];
    }
  }

  /**
   * 更新设备最后连接时间
   */
  updateDeviceLastConnected(deviceId) {
    try {
      const devices = this.getKnownDevices();
      const updatedDevices = devices.map((device) => {
        if (device.deviceId === deviceId) {
          return { ...device, lastConnected: new Date().toISOString() };
        }
        return device;
      });
      wx.setStorageSync("knownDevices", updatedDevices);
    } catch (e) {
      console.error("更新设备连接时间失败:", e);
    }
  }

  /**
   * 保存最后连接的设备
   */
  saveLastConnectedDevice(device) {
    try {
      wx.setStorageSync("lastConnectedDevice", device);
    } catch (e) {
      console.error("保存最后连接设备失败:", e);
    }
  }

  /**
   * 尝试连接设备
   */
  async tryConnectDevice(device) {
    try {
      await this.connectToKnownDevice(device);
      this.updateDeviceLastConnected(device.deviceId);
      return true;
    } catch (error) {
      console.log(`连接设备 ${device.blename} 失败:`, error);
      return false;
    }
  }

  /**
   * 连接到已知设备
   */
  async connectToKnownDevice(device) {
    return new Promise((resolve, reject) => {
      CTPL.connect(
        device,
        (success) => {
          console.log("连接成功:", success);

          // 使用全局状态管理器更新状态
          const app = getApp();
          app.bluetoothManager.updateConnectionStatus(true, device);

          // 保存最后连接的设备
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
  }

  /**
   * 智能自动连接
   * @param {Object} options - 配置选项
   * @param {boolean} options.showToast - 是否显示提示信息
   * @param {boolean} options.forceConnect - 是否强制连接（忽略当前连接状态）
   */
  async smartAutoConnect(options = {}) {
    const { showToast = true, forceConnect = false } = options;

    // 检查是否已经在连接中
    if (this.isConnecting) {
      console.log("正在连接中，跳过重复请求");
      return false;
    }

    // 检查当前连接状态
    const app = getApp();
    const currentStatus = app.bluetoothManager.getConnectionStatus();
    if (!forceConnect && currentStatus.connectionStatus) {
      console.log("蓝牙已连接，跳过自动连接");
      if (showToast) {
        wx.showToast({
          title: "蓝牙已连接",
          icon: "success",
          duration: 2000,
        });
      }
      return true;
    }

    console.log("开始智能自动连接");
    this.isConnecting = true;

    try {
      // 初始化蓝牙
      await CTPL.init();

      // 首先尝试连接上次连接的设备
      const lastDevice = this.getLastConnectedDevice();
      if (lastDevice && lastDevice.deviceId) {
        console.log("尝试连接历史设备:", lastDevice);
        const success = await this.tryConnectDevice(lastDevice);
        if (success) {
          this.isConnecting = false;
          return true;
        }
      }

      // 如果历史设备连接失败，尝试连接已知设备（按优先级和最后连接时间排序）
      const knownDevices = this.getKnownDevices();
      const sortedDevices = knownDevices.sort((a, b) => {
        if (a.lastConnected && b.lastConnected) {
          return new Date(b.lastConnected) - new Date(a.lastConnected);
        }
        if (a.lastConnected) return -1;
        if (b.lastConnected) return 1;
        return (a.priority || 0) - (b.priority || 0);
      });

      for (const device of sortedDevices) {
        console.log("尝试连接已知设备:", device);
        const success = await this.tryConnectDevice(device);
        if (success) {
          this.isConnecting = false;
          return true;
        }
      }

      console.log("所有设备连接失败");
      if (showToast) {
        wx.showToast({
          title: "未找到可用设备",
          icon: "none",
        });
      }
      return false;
    } catch (error) {
      console.error("自动连接失败:", error);
      if (showToast) {
        wx.showToast({
          title: "自动连接失败",
          icon: "error",
        });
      }
      return false;
    } finally {
      this.isConnecting = false;
    }
  }

  /**
   * 检查是否有可用设备
   */
  hasAvailableDevices() {
    const lastDevice = this.getLastConnectedDevice();
    const knownDevices = this.getKnownDevices();
    return !!(lastDevice || knownDevices.length > 0);
  }
}

// 创建单例实例
const bluetoothAutoConnect = new BluetoothAutoConnect();

export default bluetoothAutoConnect;
