// printUtils.js - 打印相关工具函数

/**
 * 智能文本换行 - 优先在标点符号处断句
 * @param {string} text - 要换行的文本
 * @param {number} maxLength - 每行最大字符数
 * @returns {Array} 分行后的文本数组
 */
const smartWrap = (text, maxLength) => {
  const lines = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    let breakPoint = maxLength;
    // 在maxLength范围内寻找最佳断点（标点符号或空格）
    for (let i = maxLength; i > Math.max(0, maxLength - 3); i--) {
      if ("，。！？、 ".includes(remaining[i])) {
        breakPoint = i + 1; // 包含标点符号
        break;
      }
    }
    lines.push(remaining.substring(0, breakPoint));
    remaining = remaining.substring(breakPoint);
  }
  if (remaining.length > 0) {
    lines.push(remaining);
  }
  return lines;
};

/**
 * 格式化订单ID - 如果太长则分行显示
 * @param {string} orderId - 订单ID
 * @param {string} prefix - 前缀文本（如"订单:"或"ID:"）
 * @returns {Array} 格式化后的文本行数组
 */
const formatOrderId = (orderId, prefix = "订单:") => {
  if (orderId.length > 15) {
    // 长ID分两行显示
    const firstPart = orderId.substring(0, 15);
    const secondPart = orderId.substring(15);
    const lines = [`${prefix}${firstPart}`];
    if (secondPart) {
      lines.push(`    ${secondPart}`);
    }
    return lines;
  } else {
    return [`${prefix} ${orderId}`];
  }
};

/**
 * 格式化备注信息 - 智能分行
 * @param {string} notes - 备注内容
 * @returns {Array} 格式化后的文本行数组
 */
const formatNotes = (notes) => {
  if (!notes) return [];

  if (notes.length > 9) {
    const noteLines = smartWrap(notes, 9);
    return noteLines.map((line, index) =>
      index === 0 ? `备注:${line}` : `    ${line}`
    );
  } else {
    return [`备注:${notes}`];
  }
};

/**
 * 格式化地址信息
 * @param {Object} addr - 地址对象
 * @returns {Array} 格式化后的地址行数组
 */
const formatAddress = (addr) => {
  const addrLines = [];

  // 详细地址：优化显示
  const addrParts = [
    addr.address || "",
    addr.city || "",
    addr.postalCode || "",
    addr.country || "",
  ]
    .filter(Boolean)
    .filter((item) => item !== "undefined" && item.trim() !== "");

  if (addrParts.length > 0) {
    const addrLine = addrParts.join(" ");
    if (addrLine.length > 20) {
      // 如果地址太长，分行显示
      addrParts.forEach((part) => {
        if (part.length > 0) addrLines.push(`地址:${part}`);
      });
    } else {
      addrLines.push(`地址:${addrLine}`);
    }
  }

  return addrLines;
};

/**
 * 格式化时间戳
 * @param {string} timestamp - 时间戳
 * @returns {string} 格式化后的时间字符串
 */
const formatTimestamp = (timestamp) => {
  if (!timestamp) return "";

  const date = new Date(timestamp);
  const dateStr = `${
    date.getMonth() + 1
  }/${date.getDate()}/${date.getFullYear()}`;
  const timeStr = `${date.getHours()}:${date
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
  return `${dateStr}, ${timeStr}`;
};

/**
 * 构建单个订单的打印内容
 * @param {Object} order - 订单对象
 * @param {string} orderId - 订单ID（用于确保与UI一致）
 * @param {Object} options - 可选参数
 * @returns {Array} 打印内容行数组
 */
const buildOrderPrintContent = (order, orderId, options = {}) => {
  const {
    isFromBatch = false,
    currentSlot = "",
    orderIndex = 0,
    totalOrders = 0,
  } = options;
  const content = [];

  // 如果是批量打印，添加标题行
  if (isFromBatch) {
    content.push(`产品${currentSlot}-${orderIndex + 1}/${totalOrders}`);
  }

  // 订单ID - 智能分行
  const idLines = formatOrderId(orderId, isFromBatch ? "ID:" : "订单:");
  content.push(...idLines);

  // 用户信息
  const userName = (order.user && order.user.name) || "";
  if (userName) content.push(`用户:${userName}`);

  // 地址信息
  const addr = order.shippingAddress || {};
  if (addr.room) {
    content.push(`房间:${addr.room}`);
  }

  // 备注信息 - 智能分行
  const notes = addr.notes || order.notes;
  if (notes) {
    const noteLines = formatNotes(notes);
    content.push(...noteLines);
  }

  // 联系电话
  if (addr.phone || order.phone) {
    content.push(`电话:${addr.phone || order.phone}`);
  }

  // 详细地址
  const addressLines = formatAddress(addr);
  content.push(...addressLines);

  // 创建时间
  const ts = order.timestamps || {};
  if (ts.createdAt) {
    const timeStr = isFromBatch
      ? `创建:${formatTimestamp(ts.createdAt)}`
      : `创建: ${ts.createdAt}`;
    content.push(timeStr);
  }

  // 分隔线和商品明细
  if (isFromBatch) {
    content.push("" + "-".repeat(20));
    content.push("商品明细:");
  } else {
    content.push("------------------------------");
    content.push("商品明细");
  }

  // 商品详情
  const orderItems = order.orderItems || [];
  orderItems.forEach((item, idx) => {
    const name = item.name || "";
    const qty = item.qty || 0;
    const price = item.price || 0;

    if (isFromBatch) {
      // 批量打印：紧凑显示
      content.push(`${idx + 1}.${name}`);
      content.push(`  x${qty} ￥${price}`);
    } else {
      // 单个打印：详细显示
      content.push(`${idx + 1}. ${name}`);
      content.push(`   x${qty}  单价:￥${price}`);
    }
  });

  if (!isFromBatch) {
    content.push("------------------------------");
  }

  return content;
};

module.exports = {
  smartWrap,
  formatOrderId,
  formatNotes,
  formatAddress,
  formatTimestamp,
  buildOrderPrintContent,
};
