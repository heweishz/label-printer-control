// index.js
import CTPL from "../../web-CTPL-SDK/ctpl.js";

Page({
  /**
   * 页面的初始数据
   */
  data: {
    blename: "",
    deviceId: "",
    connectionStatus: false, //蓝牙连接状态
    order: null,

    products: [],
    productsJson: "",
    slotOrders: [],
    slotOrdersJson: "",
    currentSlot: "",
    autoConnecting: false, // 自动连接状态
    lastConnectedDevice: null, // 上次连接的设备信息
    knownDevices: [], // 已知设备列表
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad: function (options) {
    const $this = this;

    // 初始化已知设备数据（基于你的K31A打印机）
    this.initializeKnownDevices();

    this.setData({ blename: options.blename ? `${options.blename}` : "" });
    this.setData({ deviceId: options.deviceId ? `${options.deviceId}` : "" });

    // 如果从连接页带回了设备信息，默认认为已连接
    if (this.data.deviceId) {
      this.setData({ connectionStatus: true });
      // 保存连接设备信息
      this.saveLastConnectedDevice({
        blename: this.data.blename,
        deviceId: this.data.deviceId,
      });
    }

    // 智能自动连接：优先尝试已知设备
    this.smartAutoConnect();

    // 监听蓝牙连接状态变化
    wx.onBLEConnectionStateChange(function (res) {
      // 仅处理当前设备的连接事件
      if (res.deviceId && res.deviceId !== $this.data.deviceId) return;
      if (!res.connected) {
        // 设备已断开连接，处理相关逻辑
        $this.setData({
          blename: "",
          deviceId: "",
          connectionStatus: false,
        });
        wx.closeBluetoothAdapter();
      } else {
        $this.setData({
          connectionStatus: true,
        });
        // 保存成功连接的设备
        $this.saveLastConnectedDevice({
          blename: $this.data.blename,
          deviceId: $this.data.deviceId,
        });
      }
    });
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady: function () {},

  /**
   * 生命周期函数--监听页面显示
   */
  onShow: function () {
    // 进入页面时校验连接是否仍然有效
    const { deviceId } = this.data;
    if (!deviceId) return;
    wx.getBLEDeviceServices({
      deviceId,
      success: () => {
        this.setData({ connectionStatus: true });
      },
      fail: () => {
        this.setData({ connectionStatus: false, blename: "", deviceId: "" });
      },
    });
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide: function () {},

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload: function () {
    // 解除全局连接状态监听，避免重复回调
    if (wx.offBLEConnectionStateChange) {
      try {
        wx.offBLEConnectionStateChange();
      } catch (e) {}
    }
  },

  /**
   * 页面相关事件处理函数--监听用户下拉动作
   */
  onPullDownRefresh: function () {},

  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom: function () {},

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage: function () {},

  // 初始化已知设备数据（基于图像中的K31A打印机）
  initializeKnownDevices() {
    const knownDevices = [
      {
        blename: "K31A-K31A",
        deviceId: "B510D6F5-C133-DA91-661A-3E4170D2128C",
        name: "CT K31A 标签打印机",
        type: "label_printer",
        lastConnected: null,
        priority: 1, // 优先级：1=最高
        isDefault: true,
      },
      // 可以添加更多已知设备
      {
        blename: "CT-Printer",
        deviceId: "simulated-device-id-001",
        name: "CT 备用打印机",
        type: "label_printer",
        lastConnected: null,
        priority: 2,
        isDefault: false,
      },
    ];

    // 合并本地存储的设备信息
    try {
      const savedDevices = wx.getStorageSync("knownDevices");
      if (savedDevices && Array.isArray(savedDevices)) {
        // 合并已知设备和保存的设备，去重
        const mergedDevices = [...knownDevices];
        savedDevices.forEach((saved) => {
          const existing = mergedDevices.find(
            (d) => d.deviceId === saved.deviceId
          );
          if (existing) {
            // 更新已存在设备的连接时间
            existing.lastConnected = saved.lastConnected;
          } else {
            // 添加新设备
            mergedDevices.push(saved);
          }
        });
        this.setData({ knownDevices: mergedDevices });
      } else {
        this.setData({ knownDevices });
      }
    } catch (e) {
      console.error("读取已知设备失败:", e);
      this.setData({ knownDevices });
    }

    console.log("已知设备初始化完成:", this.data.knownDevices);
  },

  // 智能自动连接：优先已知设备，然后历史设备
  async smartAutoConnect() {
    if (this.data.connectionStatus || this.data.autoConnecting) {
      return; // 已经连接或正在连接中
    }

    console.log("=== 开始智能自动连接 ===");
    this.setData({ autoConnecting: true });

    try {
      // 初始化蓝牙适配器
      await CTPL.init();

      // 第一优先级：尝试默认设备（K31A）
      const defaultDevice = this.data.knownDevices.find((d) => d.isDefault);
      if (defaultDevice) {
        console.log("尝试连接默认设备:", defaultDevice);
        const success = await this.tryConnectDevice(defaultDevice);
        if (success) return;
      }

      // 第二优先级：尝试历史连接设备
      const lastDevice = this.getLastConnectedDevice();
      if (lastDevice && lastDevice.deviceId) {
        console.log("尝试连接历史设备:", lastDevice);
        const success = await this.tryConnectDevice(lastDevice);
        if (success) return;
      }

      // 第三优先级：按优先级尝试其他已知设备
      const sortedDevices = this.data.knownDevices
        .filter((d) => !d.isDefault)
        .sort((a, b) => a.priority - b.priority);

      for (const device of sortedDevices) {
        console.log("尝试连接已知设备:", device);
        const success = await this.tryConnectDevice(device);
        if (success) return;
      }

      console.log("所有自动连接尝试均失败");
      wx.showToast({
        title: "未找到可连接设备",
        icon: "none",
        duration: 2000,
      });
    } catch (error) {
      console.log("智能连接初始化失败:", error);
    } finally {
      this.setData({ autoConnecting: false });
    }
  },

  // 尝试连接单个设备
  async tryConnectDevice(device) {
    try {
      await this.connectToKnownDevice(device);

      // 更新设备的最后连接时间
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

    // 保存到本地存储
    try {
      wx.setStorageSync("knownDevices", devices);
    } catch (e) {
      console.error("保存设备信息失败:", e);
    }
  },

  // 保存上次连接的设备信息
  saveLastConnectedDevice(device) {
    try {
      wx.setStorageSync("lastConnectedDevice", device);
      this.setData({ lastConnectedDevice: device });
      console.log("保存设备信息:", device);
    } catch (e) {
      console.error("保存设备信息失败:", e);
    }
  },

  // 获取上次连接的设备信息
  getLastConnectedDevice() {
    try {
      const device = wx.getStorageSync("lastConnectedDevice");
      if (device) {
        this.setData({ lastConnectedDevice: device });
        return device;
      }
    } catch (e) {
      console.error("获取设备信息失败:", e);
    }
    return null;
  },

  // 尝试自动连接
  async tryAutoConnect() {
    if (this.data.connectionStatus || this.data.autoConnecting) {
      return; // 已经连接或正在连接中
    }

    const lastDevice = this.getLastConnectedDevice();
    if (!lastDevice || !lastDevice.deviceId) {
      console.log("没有上次连接的设备信息");
      return;
    }

    console.log("尝试自动连接到设备:", lastDevice);
    this.setData({ autoConnecting: true });

    try {
      // 初始化蓝牙适配器
      await CTPL.init();

      // 尝试直接连接到已知设备
      await this.connectToKnownDevice(lastDevice);
    } catch (error) {
      console.log("自动连接失败:", error);
      wx.showToast({
        title: "自动连接失败",
        icon: "none",
        duration: 2000,
      });
    } finally {
      this.setData({ autoConnecting: false });
    }
  },

  // 连接到已知设备
  async connectToKnownDevice(device) {
    return new Promise((resolve, reject) => {
      CTPL.connect(
        device,
        (success) => {
          console.log("自动连接成功:", success);
          this.setData({
            blename: device.blename,
            deviceId: device.deviceId,
            connectionStatus: true,
          });
          wx.showToast({
            title: "自动连接成功",
            icon: "success",
            duration: 2000,
          });
          resolve(success);
        },
        (error) => {
          console.log("自动连接失败:", error);
          reject(error);
        }
      );
    });
  },

  // 手动重连
  async reconnectToLastDevice() {
    const lastDevice = this.getLastConnectedDevice();
    if (!lastDevice) {
      wx.showToast({
        title: "没有历史连接设备",
        icon: "none",
      });
      return;
    }

    wx.showLoading({ title: "重新连接中..." });

    try {
      await this.connectToKnownDevice(lastDevice);
    } catch (error) {
      wx.showToast({
        title: "重连失败",
        icon: "none",
      });
    } finally {
      wx.hideLoading();
    }
  },

  // 连接指定设备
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
        icon: "none",
      });
    } finally {
      wx.hideLoading();
    }
  },

  //连接蓝牙
  goBle() {
    if (this.data.blename) {
      // 断开连接
      CTPL.disconnect();
      this.setData({
        blename: "",
        deviceId: "",
        connectionStatus: false,
      });
      wx.showToast({
        title: "已断开连接",
        icon: "success",
      });
    } else {
      // 跳转到连接页面
      wx.navigateTo({
        url: "/pages/connect/connect",
      });
    }
  },

  // 请求产品数据
  testProductsRequest() {
    wx.request({
      url: "https://buyifang.whtec.net/api/products?deadlineFilter=expired_recent&page=1&sort=-name&select=name,slot,shippingAddress",
      method: "GET",
      timeout: 10000,
      success: (res) => {
        console.log("Products API response:", res);
        const payload =
          res && res.data && res.data.data ? res.data.data : res.data;

        if (res.statusCode === 200 && payload) {
          const productsList = Array.isArray(payload)
            ? payload
            : payload && Array.isArray(payload.products)
            ? payload.products
            : [payload];

          // Extract name, slot, and room fields from each product
          const normalizedProducts = productsList.map((product) => {
            const shippingAddress = product.shippingAddress || {};
            return {
              id: product._id || product.id || "",
              name: product.name || "",
              slot: product.slot || "",
              room: shippingAddress.room || "",
              shippingAddress: {
                address: shippingAddress.address || "",
                city: shippingAddress.city || "",
                postalCode: shippingAddress.postalCode || "",
                country: shippingAddress.country || "",
                room: shippingAddress.room || "",
              },
            };
          });

          this.setData({
            products: normalizedProducts,
            productsJson: JSON.stringify(payload, null, 2),
          });

          wx.showToast({
            title: `成功获取${normalizedProducts.length}个产品`,
            icon: "success",
          });
        } else {
          wx.showToast({
            title: `状态码 ${res.statusCode}`,
            icon: "none",
          });
        }
      },
      fail: (err) => {
        console.error("Products request failed:", err);
        wx.showToast({
          title: "请求失败",
          icon: "none",
        });
      },
    });
  },

  // 点击slot获取该slot的订单
  handleSlotClick(e) {
    const slot = e.currentTarget.dataset.slot;
    if (!slot) {
      wx.showToast({ title: "插槽信息为空", icon: "none" });
      return;
    }

    wx.request({
      url: `https://buyifang.whtec.net/api/orders/slot/${slot}`,
      method: "GET",
      timeout: 10000,
      success: (res) => {
        console.log(`Slot ${slot} orders response:`, res);
        const payload =
          res && res.data && res.data.data ? res.data.data : res.data;

        if (res.statusCode === 200 && payload) {
          const ordersList = Array.isArray(payload)
            ? payload
            : payload && Array.isArray(payload.orders)
            ? payload.orders
            : [payload];

          // Normalize the orders data similar to testOrderRequest
          const normalizedOrders = ordersList.map((o) => {
            const items = (o.orderItems || o.items || []).map((it) => ({
              productId: it.productId || it.product || "",
              name: it.name || it.productName || "",
              qty: it.qty || it.quantity || 0,
              price: it.price || it.unitPrice || 0,
            }));
            return {
              id: o.orderId || o._id || o.id || "",
              timestamps: {
                createdAt: o.createdAt || o.orderDate || "",
                updatedAt: o.updatedAt || "",
              },
              user: {
                id: (o.user && (o.user._id || o.user.id)) || o.userId || "",
                name:
                  (o.user && (o.user.name || o.user.username)) ||
                  o.customerName ||
                  "",
              },
              shippingAddress: {
                address:
                  (o.shippingAddress &&
                    (o.shippingAddress.address || o.shippingAddress.line1)) ||
                  "",
                city: (o.shippingAddress && o.shippingAddress.city) || "",
                postalCode:
                  (o.shippingAddress &&
                    (o.shippingAddress.postalCode || o.shippingAddress.zip)) ||
                  "",
                country: (o.shippingAddress && o.shippingAddress.country) || "",
                room: (o.shippingAddress && o.shippingAddress.room) || "",
              },
              orderItems: items,
            };
          });

          this.setData({
            slotOrders: normalizedOrders,
            slotOrdersJson: JSON.stringify(payload, null, 2),
            currentSlot: slot,
          });

          wx.showToast({
            title: `插槽 ${slot} 获取${normalizedOrders.length}个订单`,
            icon: "success",
          });
        } else {
          wx.showToast({
            title: `状态码 ${res.statusCode}`,
            icon: "none",
          });
        }
      },
      fail: (err) => {
        console.error(`Slot ${slot} request failed:`, err);
        wx.showToast({
          title: "请求失败",
          icon: "none",
        });
      },
    });
  },

  // 测试不同纸张类型设置
  async testPaperTypeSettings() {
    try {
      console.log("=== 测试纸张类型设置 ===");

      // 查询当前纸张类型
      const currentType = await CTPL.queryPaperType();
      console.log("当前纸张类型:", currentType);

      // 尝试多种纸张类型设置
      const paperTypes = [
        { value: 0, name: "间隙纸" },
        { value: 2, name: "黑标纸" },
        { value: 3, name: "标签模式(黑标纸)" },
      ];

      for (const paperType of paperTypes) {
        console.log(
          `尝试设置纸张类型为 ${paperType.value} (${paperType.name})`
        );
        CTPL.setPaperType(paperType.value);
        await new Promise((resolve) => setTimeout(resolve, 500));

        const result = await CTPL.queryPaperType();
        console.log(`设置 ${paperType.value} 后查询结果:`, result);

        if (result === paperType.value) {
          wx.showToast({
            title: `成功设置为: ${paperType.name}`,
            icon: "success",
            duration: 2000,
          });
          return; // 成功设置，退出循环
        }
      }

      // 如果所有类型都设置失败
      wx.showToast({
        title: "无法更改纸张类型",
        icon: "none",
        duration: 3000,
      });
    } catch (e) {
      console.error("纸张类型测试失败:", e);
      wx.showToast({
        title: "纸张类型测试失败",
        icon: "none",
      });
    }
  },

  // 测试打印机状态和简单打印
  async testPrinterStatus() {
    if (!this.data.connectionStatus || !this.data.deviceId) {
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    console.log("=== 测试打印机状态 ===");

    try {
      // 查询打印机状态
      const printStatus = await CTPL.printStateInfo();
      console.log("打印机状态:", printStatus);

      const paperType = await CTPL.queryPaperType();
      console.log("纸张类型:", paperType);

      const memoryPrint = await CTPL.queryMemoryPrint();
      console.log("记忆打印:", memoryPrint);

      // 测试简单打印
      console.log("开始测试简单打印");

      CTPL.setMemoryPrint(0);
      CTPL.setPaperType(0);
      CTPL.setSize(30, 30);
      CTPL.setReference(0, 0);

      // 清除缓存并绘制简单文本
      CTPL.clearCache();
      CTPL.drawText(8, 16, 0, 1, 1, "=== 打印机测试 ===");
      CTPL.drawText(
        8,
        40,
        0,
        1,
        1,
        "测试时间: " + new Date().toLocaleTimeString()
      );
      CTPL.drawText(8, 64, 0, 1, 1, "设备: " + this.data.blename);
      CTPL.drawText(8, 88, 0, 1, 1, "纸张类型: " + paperType);
      CTPL.drawText(8, 112, 0, 1, 1, "=== 测试结束 ===");

      CTPL.setPrintCopies(1, 1);

      CTPL.execute(() => {
        console.log("测试打印执行完成");
        wx.showToast({
          title: "测试打印已发送",
          icon: "success",
          duration: 3000,
        });
      });
    } catch (error) {
      console.error("打印机测试失败:", error);
      wx.showToast({
        title: "打印机测试失败: " + error.message,
        icon: "none",
        duration: 3000,
      });
    }
  },

  // 打印所有插槽订单
  async printAllSlotOrders() {
    if (!this.data.connectionStatus || !this.data.deviceId) {
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    const orders = this.data.slotOrders || [];
    console.log("=== printAllSlotOrders 开始 ===");
    console.log("订单数量:", orders.length);
    console.log("订单数据:", orders);

    if (orders.length === 0) {
      wx.showToast({ title: "没有订单可打印", icon: "none" });
      return;
    }

    try {
      // 禁用记忆打印
      CTPL.setMemoryPrint(0); // 关闭记忆打印

      // 查询当前纸张类型
      try {
        const currentPaperType = await CTPL.queryPaperType();
        console.log("批量打印前当前纸张类型:", currentPaperType);

        // 如果当前是连续纸(1)，强制尝试多种间隙纸设置
        if (currentPaperType === 1) {
          console.log("检测到连续纸模式，尝试强制切换到间隙纸");

          // 尝试多种间隙纸模式
          const gapPaperTypes = [0, 2, 3];
          for (const paperType of gapPaperTypes) {
            CTPL.setPaperType(paperType);
            await new Promise((resolve) => setTimeout(resolve, 200));

            const checkResult = await CTPL.queryPaperType();
            if (checkResult !== 1) {
              console.log(`成功切换到纸张类型: ${checkResult}`);
              break;
            }
          }
        }
      } catch (e) {
        console.log("纸张类型处理失败:", e);
      }

      // 改为逐个订单打印，每个订单一张标签，遵循正确的CTPL流程
      console.log("=== 批量打印开始 ===");
      console.log("订单总数:", orders.length);
      console.log(
        "订单ID列表:",
        orders.map((o) => o.id)
      );

      let printExecutionCount = 0; // 计数器：跟踪实际执行的打印次数

      for (let orderIndex = 0; orderIndex < orders.length; orderIndex++) {
        const order = orders[orderIndex];
        console.log(
          `打印第${orderIndex + 1}/${orders.length}个订单:`,
          order.id
        );

        // 为每个订单构建优化的内容布局
        let orderContent = [];

        // 标题行：简化插槽信息
        orderContent.push(
          `插槽${this.data.currentSlot}-${orderIndex + 1}/${orders.length}`
        );

        // 订单ID：截取显示前12位 + 后4位
        const orderId = order.id || "";
        const shortOrderId =
          orderId.length > 16
            ? `${orderId.substring(0, 8)}...${orderId.substring(
                orderId.length - 4
              )}`
            : orderId;
        orderContent.push(`ID:${shortOrderId}`);

        // 用户信息
        const userName = (order.user && order.user.name) || "";
        if (userName) orderContent.push(`用户:${userName}`);

        // 地址信息：分行显示，优先房间号
        const addr = order.shippingAddress || {};
        if (addr.room) {
          orderContent.push(`房间:${addr.room}`);
        }

        // 详细地址：优化显示
        const addrParts = [
          addr.address || "",
          addr.city || "",
          addr.postalCode || "",
        ]
          .filter(Boolean)
          .filter((item) => item !== "undefined" && item.trim() !== "");

        if (addrParts.length > 0) {
          const addrLine = addrParts.join(" ");
          // 如果地址太长，分行显示
          if (addrLine.length > 20) {
            addrParts.forEach((part) => {
              if (part.length > 0) orderContent.push(`地址:${part}`);
            });
          } else {
            orderContent.push(`地址:${addrLine}`);
          }
        }

        // 创建时间：简化格式
        const ts = order.timestamps || {};
        if (ts.createdAt) {
          const date = new Date(ts.createdAt);
          const dateStr = `${
            date.getMonth() + 1
          }/${date.getDate()}/${date.getFullYear()}`;
          const timeStr = `${date.getHours()}:${date
            .getMinutes()
            .toString()
            .padStart(2, "0")}`;
          orderContent.push(`创建:${dateStr}, ${timeStr}`);
        }

        orderContent.push("" + "-".repeat(20)); // 缩短分隔线
        orderContent.push("商品明细:");

        const orderItems = order.orderItems || [];
        console.log(`订单${orderIndex + 1}包含商品数量:`, orderItems.length);

        orderItems.forEach((item, idx) => {
          const name = item.name || "";
          const qty = item.qty || 0;
          const price = item.price || 0;
          console.log(`  商品${idx + 1}: ${name} x${qty}`);

          // 商品名称：如果太长就截取
          const shortName =
            name.length > 15 ? `${name.substring(0, 15)}...` : name;
          orderContent.push(`${idx + 1}.${shortName}`);
          orderContent.push(`  x${qty} ￥${price}`);
        });

        const orderText = orderContent.join("\n");
        const orderLines = orderText.split("\n");

        console.log(`订单${orderIndex + 1}内容行数:`, orderLines.length);

        // === 遵循正确的CTPL打印流程 ===
        console.log(`=== 开始打印订单${orderIndex + 1} (遵循CTPL流程) ===`);

        // 1. 强制关闭记忆打印
        CTPL.setMemoryPrint(0);
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 2. 设置标签尺寸 (必须在clearCache之前)
        CTPL.setSize(30, 30); // 30x30mm 标签
        await new Promise((resolve) => setTimeout(resolve, 100));
        CTPL.setReference(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 3. 清除缓存 (必须在setSize之后)
        CTPL.clearCache();
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 4. 逐行绘制当前订单
        let y = 16;
        const lineHeight = 24;

        console.log(`开始绘制订单${orderIndex + 1}，共${orderLines.length}行`);
        orderLines.forEach((line, lineIndex) => {
          if (line.trim()) {
            console.log(
              `绘制行${lineIndex + 1}: ${line.trim().substring(0, 30)}...`
            );
            CTPL.drawText(8, y, 0, 1, 1, line.trim());
            y += lineHeight;
          } else {
            y += lineHeight / 2;
          }
        });

        // 5. 设置打印份数
        CTPL.setPrintCopies(1, 1);

        console.log(`准备执行订单${orderIndex + 1}的打印命令`);

        // 6. 执行打印并等待完成
        await new Promise((resolve) => {
          printExecutionCount++; // 增加计数器
          console.log(
            `>>> 执行第${printExecutionCount}次打印命令 (订单${
              orderIndex + 1
            }) <<<`
          );

          CTPL.execute(() => {
            console.log(
              `*** 第${printExecutionCount}次打印回调执行 (订单${
                orderIndex + 1
              }) ***`
            );
            setTimeout(() => {
              console.log(
                `*** 第${printExecutionCount}次打印完全完成 (订单${
                  orderIndex + 1
                }) ***`
              );
              resolve();
            }, 1000); // 增加等待时间确保打印完成
          });
        });

        // 7. 订单间充分暂停，确保打印机状态清理
        if (orderIndex < orders.length - 1) {
          console.log("等待下一订单打印，清理打印机状态...");
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      // 所有订单打印完成
      console.log("=== 批量打印结束 ===");
      console.log(`预期打印次数: ${orders.length}`);
      console.log(`实际执行次数: ${printExecutionCount}`);

      setTimeout(() => {
        CTPL.setMemoryPrint(0);
        console.log("所有订单打印完成，记忆打印已关闭");
      }, 100);

      wx.showToast({
        title: `${orders.length}个订单全部打印完成 (执行${printExecutionCount}次)`,
        icon: "success",
        duration: 3000,
      });
    } catch (err) {
      console.error("批量打印失败:", err);
      wx.showToast({ title: "批量打印失败", icon: "none" });
    }
  },

  // 打印订单（使用 ESC 指令简单打印文本）
  async handlePrint(e) {
    console.log("=== handlePrint 开始执行 ===");
    console.log("事件对象:", e);

    const orderId = e.currentTarget.dataset.id;
    console.log("提取的订单ID:", orderId);

    if (!this.data.connectionStatus || !this.data.deviceId) {
      console.log("蓝牙未连接");
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    console.log("当前slot订单数据:", this.data.slotOrders);
    const order = (this.data.slotOrders || []).find((o) => o.id === orderId);
    console.log("找到的订单:", order);

    if (!order) {
      console.log("未找到订单，订单ID:", orderId);
      wx.showToast({ title: "未找到订单", icon: "none" });
      return;
    }

    try {
      // 构建打印内容
      let content = [];

      // 基础信息
      content.push(`订单: ${order.id}`);
      content.push(`用户: ${(order.user && order.user.name) || ""}`);

      const addr = order.shippingAddress || {};
      const addrLine = [
        addr.room ? `房间:${addr.room}` : "",
        addr.address || "",
        addr.city || "",
        addr.postalCode || "",
        addr.country || "",
      ]
        .filter(Boolean)
        .filter((item) => item !== "undefined" && item.trim() !== "")
        .join(" ");
      if (addrLine) content.push(`地址: ${addrLine}`);

      const ts = order.timestamps || {};
      if (ts.createdAt) content.push(`创建: ${ts.createdAt}`);

      content.push("------------------------------");
      content.push("商品明细");
      (order.orderItems || []).forEach((it, idx) => {
        const name = it.name || "";
        const qty = it.qty || 0;
        const price = it.price || 0;
        content.push(`${idx + 1}. ${name}`);
        content.push(`   x${qty}  单价:￥${price}`);
      });

      content.push("------------------------------");

      // 合并为单一文本
      const printText = content.join("\n");

      console.log("开始设置打印参数");

      // 禁用记忆打印
      CTPL.setMemoryPrint(0); // 关闭记忆打印

      // 查询当前纸张类型并确保使用间隙纸
      try {
        const currentPaperType = await CTPL.queryPaperType();
        console.log("个人打印-当前纸张类型:", currentPaperType);

        // 确保使用间隙纸模式
        if (currentPaperType !== 0) {
          console.log("切换到间隙纸模式");
          CTPL.setPaperType(0);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      } catch (e) {
        console.log("纸张类型处理失败:", e);
        CTPL.setPaperType(0); // 强制设置
      }

      // 设置标签尺寸和参考点
      CTPL.setSize(30, 30); // 30x30mm 标签
      await new Promise((resolve) => setTimeout(resolve, 100));
      CTPL.setReference(0, 0);
      await new Promise((resolve) => setTimeout(resolve, 50));

      console.log("开始打印，内容长度:", printText.length);
      console.log("打印内容预览:", printText.substring(0, 100) + "...");

      // 尝试使用CTPL标准命令而不是ESC命令
      let y = 16;
      const lineHeight = 24;
      const lines = printText.split("\n");

      console.log("分行打印，总行数:", lines.length);

      // 逐行绘制文本
      lines.forEach((line, index) => {
        if (line.trim()) {
          console.log(`绘制第${index + 1}行:`, line.substring(0, 20) + "...");
          CTPL.drawText(8, y, 0, 1, 1, line.trim());
          y += lineHeight;
        } else {
          y += lineHeight / 2; // 空行占用较少空间
        }
      });

      CTPL.setPrintCopies(1, 1);

      console.log("执行打印命令");
      CTPL.execute(() => {
        console.log("打印执行回调触发");
        setTimeout(() => {
          CTPL.setMemoryPrint(0);
          console.log("记忆打印已关闭");
        }, 100);
        wx.showToast({ title: "打印执行完成", icon: "success" });
      });
    } catch (err) {
      console.error("打印失败:", err);
      wx.showToast({ title: "打印失败", icon: "none" });
    }
  },
});
