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
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad: function (options) {
    const $this = this;
    this.setData({ blename: options.blename ? `${options.blename}` : "" });
    this.setData({ deviceId: options.deviceId ? `${options.deviceId}` : "" });
    // 如果从连接页带回了设备信息，默认认为已连接
    if (this.data.deviceId) {
      this.setData({ connectionStatus: true });
    }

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
      url: "https://buyifang.whtec.net/api/products?page=1&sort=-name&select=name,slot,shippingAddress",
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

  // 打印所有插槽订单
  async printAllSlotOrders() {
    if (!this.data.connectionStatus || !this.data.deviceId) {
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }

    const orders = this.data.slotOrders || [];
    if (orders.length === 0) {
      wx.showToast({ title: "没有订单可打印", icon: "none" });
      return;
    }

    try {
      // 构建完整的打印内容
      let content = [];

      // 打印标题
      content.push(`插槽 ${this.data.currentSlot} 所有订单`);
      content.push(`总计: ${orders.length} 个订单`);
      content.push("==============================");
      content.push(""); // 空行

      // 逐个添加每个订单
      orders.forEach((order, orderIndex) => {
        content.push(`订单 ${orderIndex + 1}/${orders.length}`);
        content.push(`订单ID: ${order.id}`);
        content.push(`用户: ${(order.user && order.user.name) || ""}`);

        const addr = order.shippingAddress || {};
        const addrLine = [
          addr.room ? `房间:${addr.room}` : "",
          addr.address,
          addr.city,
          addr.postalCode,
          addr.country,
        ]
          .filter(Boolean)
          .join(" ");
        if (addrLine) content.push(`地址: ${addrLine}`);

        const ts = order.timestamps || {};
        if (ts.createdAt) content.push(`创建: ${ts.createdAt}`);

        content.push("------------------------------");
        content.push("商品明细:");
        (order.orderItems || []).forEach((item, idx) => {
          const name = item.name || "";
          const qty = item.qty || 0;
          const price = item.price || 0;
          content.push(`${idx + 1}. ${name}`);
          content.push(`   x${qty}  单价:￥${price}`);
        });

        content.push("------------------------------");

        // 在订单之间添加分隔
        if (orderIndex < orders.length - 1) {
          content.push("");
          content.push("==============================");
          content.push("");
        }
      });

      // 打印结束标识
      content.push("");
      content.push("==============================");
      content.push("打印完成");

      // 使用简单的文本打印命令
      const printText = content.join("\n");

      // 禁用记忆打印并使用ESC命令（避免CTPL命令泄露）
      CTPL.setMemoryPrint(0); // 关闭记忆打印
      await new Promise((resolve) => setTimeout(resolve, 50));

      // 使用ESC命令方式，避免CTPL内部命令泄露到打印内容
      CTPL.escInitPrinter(); // 初始化ESC打印机

      // 设置对齐和字体
      CTPL.escDrawText(0, 1, 1, printText); // 左对齐，正常字体大小

      // 执行ESC打印
      CTPL.escExcute(() => {
        // 打印完成后确保记忆打印关闭
        setTimeout(() => {
          CTPL.setMemoryPrint(0);
        }, 100);
        wx.showToast({
          title: `已发送打印 ${orders.length} 个订单`,
          icon: "success",
        });
      });
    } catch (err) {
      console.error("批量打印失败:", err);
      wx.showToast({ title: "批量打印失败", icon: "none" });
    }
  },

  // 打印订单（使用 ESC 指令简单打印文本）
  async handlePrint(e) {
    const orderId = e.currentTarget.dataset.id;
    if (!this.data.connectionStatus || !this.data.deviceId) {
      wx.showToast({ title: "请先连接蓝牙", icon: "none" });
      return;
    }
    const order = (this.data.slotOrders || []).find((o) => o.id === orderId);
    if (!order) {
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
        addr.address,
        addr.city,
        addr.postalCode,
        addr.country,
      ]
        .filter(Boolean)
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

      // 禁用记忆打印并使用ESC命令（避免CTPL命令泄露）
      CTPL.setMemoryPrint(0); // 关闭记忆打印
      await new Promise((resolve) => setTimeout(resolve, 50));

      // 使用ESC命令方式，避免CTPL内部命令泄露到打印内容
      CTPL.escInitPrinter(); // 初始化ESC打印机

      // 设置对齐和字体
      CTPL.escDrawText(0, 1, 1, printText); // 左对齐，正常字体大小

      // 执行ESC打印
      CTPL.escExcute(() => {
        // 打印完成后确保记忆打印关闭
        setTimeout(() => {
          CTPL.setMemoryPrint(0);
        }, 100);
        wx.showToast({ title: "已发送打印", icon: "success" });
      });
    } catch (err) {
      console.error("打印失败:", err);
      wx.showToast({ title: "打印失败", icon: "none" });
    }
  },
});
