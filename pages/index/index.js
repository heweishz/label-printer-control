// index.js
import CTPL from "../../web-CTPL-SDK/ctpl.js";
import { buildOrderPrintContent } from "../../utils/printUtils.js";
import bluetoothAutoConnect from "../../utils/bluetoothAutoConnect.js";

Page({
  data: {
    // 基本状态 - 从全局状态获取
    connectionStatus: false, // 蓝牙连接状态
    blename: "", // 蓝牙设备名称
    deviceId: "", // 蓝牙设备ID

    // 业务数据
    products: [], // 产品列表
    productsJson: "", // 产品JSON数据
    slotOrders: [], // 产品订单列表
    slotOrdersJson: "", // 产品订单JSON数据
    currentSlot: "", // 当前选中的产品
    order: null, // 当前订单
  },

  onLoad(options) {
    console.log("主页面加载，参数:", options);

    // 从全局状态同步蓝牙信息
    this.syncFromGlobalState();

    // 尝试智能自动连接
    this.trySmartAutoConnect();
  },

  onShow() {
    console.log("主页面显示");
    // 从全局状态同步最新信息
    this.syncFromGlobalState();

    // 验证连接状态
    this.verifyConnection();
  },

  // 从全局状态同步数据
  syncFromGlobalState() {
    const app = getApp();
    const globalState = app.globalData.bluetoothState;

    // console.log("同步全局蓝牙状态:", globalState);

    this.setData({
      connectionStatus: globalState.connectionStatus,
      blename: globalState.blename,
      deviceId: globalState.deviceId,
    });
  },

  // 验证连接状态
  async verifyConnection() {
    const app = getApp();
    const isConnected = await app.bluetoothManager.verifyConnection();
    console.log("连接验证结果:", isConnected);
  },

  // 尝试智能自动连接
  async trySmartAutoConnect() {
    console.log("尝试智能自动连接...");

    // 检查是否有可用设备
    if (!bluetoothAutoConnect.hasAvailableDevices()) {
      console.log("没有可用设备，跳过自动连接");
      return;
    }

    // 执行智能自动连接
    const success = await bluetoothAutoConnect.smartAutoConnect({
      showToast: true,
      forceConnect: false,
    });

    if (success) {
      console.log("智能自动连接成功");
      // 同步最新状态
      this.syncFromGlobalState();
    } else {
      console.log("智能自动连接失败");
    }
  },

  // 蓝牙状态变化回调
  onBluetoothStateChange(state) {
    // console.log("主页面收到蓝牙状态变化:", state);
    this.setData({
      connectionStatus: state.connectionStatus,
      blename: state.blename,
      deviceId: state.deviceId,
    });
  },

  // 跳转到蓝牙连接页面
  goBle() {
    wx.navigateTo({
      url: "/pages/connect/connect",
    });
  },

  // 测试产品API请求
  testProductsRequest() {
    wx.request({
      url: "https://buyifang.whtec.net/api/products?deadlineFilter=expired_recent&page=1&sort=-name&select=name,slot,shippingAddress",
      method: "GET",
      success: (res) => {
        console.log("产品API响应:", res.data);

        if (res.data && res.data.products && Array.isArray(res.data.products)) {
          // 标准化产品数据
          const normalizedProducts = res.data.products.map((product) => {
            const shippingAddress = product.shippingAddress || {};
            return {
              id: product._id || product.id || "",
              name: product.name || "",
              slot: product.slot || "",
              room: shippingAddress.room || "",
              notes: shippingAddress.notes || "",
              phone: shippingAddress.phone || "",
              shippingAddress: {
                address: shippingAddress.address || "",
                city: shippingAddress.city || "",
                postalCode: shippingAddress.postalCode || "",
                country: shippingAddress.country || "",
                room: shippingAddress.room || "",
                notes: shippingAddress.notes || "",
                phone: shippingAddress.phone || "",
              },
            };
          });

          console.log("products", normalizedProducts);
          this.setData({
            products: normalizedProducts,
            productsJson: JSON.stringify(normalizedProducts, null, 2),
          });

          wx.showToast({
            title: `获取 ${normalizedProducts.length} 个产品`,
            icon: "success",
          });
        } else {
          console.log("产品数据格式异常:", res.data);
          wx.showToast({
            title: "产品数据格式异常",
            icon: "none",
          });
        }
      },
      fail: (err) => {
        console.log("产品API请求失败:", err);
        wx.showToast({
          title: "请求失败",
          icon: "none",
        });
      },
    });
  },

  // 处理插槽点击事件
  handleSlotClick(e) {
    const slot = e.currentTarget.dataset.slot;
    if (!slot) {
      wx.showToast({ title: "产品信息为空", icon: "none" });
      return;
    }

    console.log("点击产品:", slot);

    wx.request({
      url: `https://buyifang.whtec.net/api/orders/slot/${slot}`,
      method: "GET",
      success: (res) => {
        console.log("该产品订单API完整响应:", res);
        console.log("该产品订单API响应数据:", res.data);
        console.log("响应数据类型:", typeof res.data);
        console.log("是否为数组:", Array.isArray(res.data));

        // 检查不同可能的数据结构
        if (res.data) {
          if (Array.isArray(res.data)) {
            console.log("数据是直接数组格式");
          } else if (res.data.orders && Array.isArray(res.data.orders)) {
            console.log("数据在orders字段中");
          } else if (res.data.data && Array.isArray(res.data.data)) {
            console.log("数据在data字段中");
          } else {
            console.log("数据结构未知:", Object.keys(res.data));
          }
        }

        // 尝试处理不同的数据结构
        let ordersArray = null;
        if (res.data && Array.isArray(res.data)) {
          ordersArray = res.data;
        } else if (
          res.data &&
          res.data.orders &&
          Array.isArray(res.data.orders)
        ) {
          ordersArray = res.data.orders;
        } else if (res.data && res.data.data && Array.isArray(res.data.data)) {
          ordersArray = res.data.data;
        }

        if (ordersArray) {
          // 标准化订单数据
          console.log("找到订单数组，长度:", ordersArray.length);
          const normalizedOrders = ordersArray.map((o) => {
            const items = (o.orderItems || []).map((item) => ({
              productId: item.productId || "",
              name: item.name || "",
              qty: item.qty || 0,
              price: item.price || 0,
            }));

            // 调试ID映射
            const mappedId = o.id || o._id || "";
            console.log(
              `订单ID映射 - 原始: o.id=${o.id}, o._id=${o._id}, 最终: ${mappedId}`
            );

            return {
              id: mappedId,
              user: {
                id: (o.user && o.user.id) || "",
                name: (o.user && o.user.name) || "",
              },
              timestamps: {
                createdAt: (o.timestamps && o.timestamps.createdAt) || "",
                updatedAt: (o.timestamps && o.timestamps.updatedAt) || "",
              },
              shippingAddress: {
                address: (o.shippingAddress && o.shippingAddress.address) || "",
                city: (o.shippingAddress && o.shippingAddress.city) || "",
                postalCode:
                  (o.shippingAddress &&
                    (o.shippingAddress.postalCode || o.shippingAddress.zip)) ||
                  "",
                country: (o.shippingAddress && o.shippingAddress.country) || "",
                room: (o.shippingAddress && o.shippingAddress.room) || "",
                notes: (o.shippingAddress && o.shippingAddress.notes) || "",
                phone: (o.shippingAddress && o.shippingAddress.phone) || "",
              },
              orderItems: items,
            };
          });
          console.log("normalizedOrders", normalizedOrders);
          this.setData({
            slotOrders: normalizedOrders,
            slotOrdersJson: JSON.stringify(normalizedOrders, null, 2),
            currentSlot: slot,
          });

          wx.showToast({
            title: `产品 ${slot} 获取${normalizedOrders.length}个订单`,
            icon: "success",
          });
        } else {
          console.log("订单数据格式异常:", res.data);
          console.log("可能的数据结构问题:");

          if (!res.data) {
            console.log("- res.data为空");
            wx.showToast({
              title: "未返回数据",
              icon: "none",
            });
          } else if (typeof res.data === "string") {
            console.log("- 返回的是字符串，可能是错误信息:", res.data);
            wx.showToast({
              title: `API错误: ${res.data}`,
              icon: "none",
            });
          } else if (res.data.message || res.data.error) {
            console.log(
              "- API返回错误信息:",
              res.data.message || res.data.error
            );
            wx.showToast({
              title: res.data.message || res.data.error,
              icon: "none",
            });
          } else {
            console.log("- 数据结构不符合预期");
            wx.showToast({
              title: "订单数据格式异常",
              icon: "none",
            });
          }
        }
      },
      fail: (err) => {
        console.log("插槽订单API请求失败:", err);
        wx.showToast({
          title: "请求失败",
          icon: "none",
        });
      },
    });
  },

  // 打印所有产品订单
  async printAllSlotOrders() {
    if (!this.data.connectionStatus || !this.data.deviceId) {
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    const orders = this.data.slotOrders || [];
    if (orders.length === 0) {
      wx.showToast({ title: "没有订单数据", icon: "none" });
      return;
    }

    console.log(`开始批量打印 ${orders.length} 个订单`);

    try {
      // 禁用记忆打印
      CTPL.setMemoryPrint(0); // 关闭记忆打印

      // 查询当前纸张类型并确保使用间隙纸
      try {
        const currentPaperType = await CTPL.queryPaperType();
        console.log("批量打印前当前纸张类型:", currentPaperType);

        // 如果是连续纸模式，强制切换到间隙纸
        if (currentPaperType === 1) {
          console.log("检测到连续纸模式，切换到间隙纸");
          for (const paperType of [0, 2, 3]) {
            console.log(`尝试设置纸张类型: ${paperType}`);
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
        console.error("查询/设置纸张类型失败:", e);
        // 强制设置为间隙纸模式
        CTPL.setPaperType(0); // 强制设置
      }

      // 逐个打印每个订单
      for (let orderIndex = 0; orderIndex < orders.length; orderIndex++) {
        const order = orders[orderIndex];
        console.log(`开始打印第 ${orderIndex + 1} 个订单:`, order.id);

        // 使用工具函数构建打印内容
        const orderId = order.id || "";
        console.log(`批量打印 - 订单${orderIndex + 1} - 使用ID: ${orderId}`);

        const orderContent = buildOrderPrintContent(order, orderId, {
          isFromBatch: true,
          currentSlot: this.data.currentSlot,
          orderIndex: orderIndex,
          totalOrders: orders.length,
        });

        const orderText = orderContent.join("\n");
        const orderLines = orderText.split("\n");

        console.log(`订单 ${orderIndex + 1} 内容行数: ${orderLines.length}`);

        // 1. 禁用记忆打印
        CTPL.setMemoryPrint(0);
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 2. 设置标签尺寸 (必须在clearCache之前)
        CTPL.setSize(35, 30); // 30x30mm 标签
        await new Promise((resolve) => setTimeout(resolve, 100));
        CTPL.setReference(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 3. 清除缓存 (必须在setSize之后)
        CTPL.clearCache();
        await new Promise((resolve) => setTimeout(resolve, 100));

        // 4. 逐行绘制内容
        let y = 10; // 起始Y位置 - 稍微向下移动
        const lineHeight = 22; // 行高 - 增加间距以改善可读性

        orderLines.forEach((line, lineIndex) => {
          if (line.trim()) {
            console.log(`  绘制第${lineIndex + 1}行: ${line.trim()}`);
            CTPL.drawText(2, y, 0, 1, 1, line.trim());
            y += lineHeight;
          }
        });

        // 5. 设置打印份数
        CTPL.setPrintCopies(1, 1);

        // 6. 执行打印
        console.log(`开始执行订单 ${orderIndex + 1} 的打印`);
        await new Promise((resolve, reject) => {
          CTPL.execute(() => {
            console.log(`订单 ${orderIndex + 1}/${orders.length} 打印执行完成`);
            resolve();
          });
        });

        // 7. 打印间隔
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // 全部打印完成
      console.log("所有订单打印完成");
      wx.showToast({
        title: `${orders.length}个订单打印完成`,
        icon: "success",
      });

      // 最后确保关闭记忆打印
      CTPL.setMemoryPrint(0);
      console.log("所有订单打印完成，记忆打印已关闭");
    } catch (error) {
      console.error("批量打印失败:", error);
      wx.showToast({
        title: "打印失败: " + error.message,
        icon: "none",
        duration: 3000,
      });
    }
  },

  // 打印单个订单
  async handlePrint(e) {
    console.log("=== handlePrint 开始执行 ===");
    console.log("事件对象:", e);

    const orderId = e.currentTarget.dataset.id;
    console.log("从按钮获取的订单ID:", orderId);

    if (!this.data.connectionStatus || !this.data.deviceId) {
      // console.log("蓝牙未连接");
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    console.log("当前slot订单数据:", this.data.slotOrders);
    // 显示所有订单的ID用于对比
    this.data.slotOrders.forEach((o, idx) => {
      console.log(`订单${idx + 1}: UI显示ID=${o.id}, 对象:`, o);
    });

    const order = (this.data.slotOrders || []).find((o) => o.id === orderId);
    console.log("找到的订单:", order);

    if (!order) {
      console.log("未找到订单，订单ID:", orderId);
      wx.showToast({ title: "未找到订单", icon: "none" });
      return;
    }

    try {
      // 使用工具函数构建打印内容
      console.log(`单个打印 - 订单对象:`, order);
      console.log(`单个打印 - 按钮传入的ID: ${orderId}`);
      console.log(`单个打印 - 订单对象的ID: ${order.id}`);

      const content = buildOrderPrintContent(order, orderId, {
        isFromBatch: false,
      });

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
        console.error("查询纸张类型失败:", e);
        // 强制设置
        CTPL.setPaperType(0); // 强制设置
      }

      // 设置标签尺寸和参考点
      CTPL.setSize(35, 30); // 30x30mm 标签
      await new Promise((resolve) => setTimeout(resolve, 100));
      CTPL.setReference(0, 0);
      await new Promise((resolve) => setTimeout(resolve, 50));

      // 清除缓存
      CTPL.clearCache();
      await new Promise((resolve) => setTimeout(resolve, 100));

      console.log("开始绘制文本内容");

      // 绘制文本内容（逐行）
      const lines = printText.split("\n");
      let y = 10; // 起始Y位置 - 稍微向下移动
      const lineHeight = 22; // 行高 - 增加间距以改善可读性

      lines.forEach((line, index) => {
        if (line.trim()) {
          console.log(`绘制第${index + 1}行: ${line.trim()}`);
          CTPL.drawText(2, y, 0, 1, 1, line.trim());
          y += lineHeight;
        }
      });

      // 设置打印份数
      CTPL.setPrintCopies(1, 1);

      // 执行打印
      CTPL.execute(() => {
        console.log("打印执行回调触发");
        // 打印完成后关闭记忆打印
        CTPL.setMemoryPrint(0);
        console.log("记忆打印已关闭");

        wx.showToast({
          title: "已发送打印",
          icon: "success",
        });
      });
    } catch (error) {
      console.error("打印失败:", error);
      wx.showToast({
        title: "打印失败: " + error.message,
        icon: "none",
        duration: 3000,
      });
    }
  },
});
