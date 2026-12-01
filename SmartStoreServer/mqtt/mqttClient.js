const mqtt = require('mqtt');
const SensorData = require('../models/SensorData');

let client = null;

const initMQTT = () => {
  const brokerUrl = process.env.MQTT_BROKER || 'mqtt://broker.hivemq.com:1883';
  const topic = process.env.MQTT_TOPIC || 'smartstore/sensor';

  console.log(`🔌 Đang kết nối MQTT Broker: ${brokerUrl}`);
  client = mqtt.connect(brokerUrl);

  client.on('connect', () => {
    console.log(`✅ Đã kết nối MQTT Broker thành công!`);
    client.subscribe(topic, (err) => {
      if (!err) {
        console.log(`📡 Đã subscribe topic: ${topic}`);
      }
    });
  });

  client.on('message', async (subTopic, message) => {
    try {
      const data = JSON.parse(message.toString());
      console.log(`📬 Nhận dữ liệu từ ${subTopic}:`, data);

      // Lưu tự động vào DB nếu hợp lệ
      if (data.temperature !== undefined && data.humidity !== undefined) {
        await SensorData.create({
          device: data.device || 'ESP32_Store',
          temperature: Number(data.temperature),
          humidity: Number(data.humidity),
          doorStatus: data.doorStatus || 'CLOSED',
        });
      }
    } catch (err) {
      console.error('⚠️ Lỗi parse dữ liệu MQTT:', err.message);
    }
  });

  client.on('error', (err) => {
    console.error('❌ MQTT Error:', err.message);
  });
};

const sendCommand = (commandTopic, payload) => {
  if (client && client.connected) {
    client.publish(commandTopic, JSON.stringify(payload));
    console.log(`🚀 Đã gửi lệnh tới ${commandTopic}:`, payload);
  }
};

module.exports = { initMQTT, sendCommand };
