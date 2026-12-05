const { SerialPort } = require('serialport');
SerialPort.list().then((ports) => {
  if (!ports.length) console.log('Chưa thấy cổng COM. Cắm UNO bằng dây USB dữ liệu rồi chạy lại.');
  else console.table(ports.map(({ path, manufacturer, vendorId, productId }) => ({ path, manufacturer, vendorId, productId })));
}).catch((error) => { console.error(error.message); process.exitCode = 1; });
