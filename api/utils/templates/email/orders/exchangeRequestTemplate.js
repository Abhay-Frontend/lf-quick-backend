const exchangeRequestTemplate = (productName, orderId, oldSize, newSize) => {
  return `
  <div style="
    font-family: 'Segoe UI', Helvetica, Arial, sans-serif;
    background-color: #f9fafb;
    padding: 30px;
    color: #333;
  ">
    <div style="
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 12px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.05);
      overflow: hidden;
    ">
      <div style="padding: 30px;">

        <p style="font-size: 15px; line-height: 1.6;">
          We’ve received your <strong>size exchange request</strong>. Below are the details of your exchange:
        </p>

        <div style="
          background-color: #f1f5f9;
          padding: 16px;
          border-radius: 8px;
          margin: 20px 0;
          font-size: 15px;
        ">
          <p style="margin: 0;"><strong>Order ID:</strong> ${orderId}</p>
          <p style="margin: 6px 0 0;"><strong>Product:</strong> ${productName}</p>
          <p style="margin: 6px 0 0;"><strong>Old Size:</strong> ${oldSize}</p>
          <p style="margin: 6px 0 0;"><strong>New Size Requested:</strong> ${newSize}</p>
        </div>

        <p style="font-size: 15px; line-height: 1.6;">
          Your pickup will be <strong>scheduled soon</strong>.  
          You will receive pickup and tracking updates.
        </p>

        <p style="font-size: 15px; line-height: 1.6;">
          If you need any help, feel free to reply to this email.
        </p>

        <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;" />

        <p style="font-size: 14px; color: #555; text-align: center;">
          — The LaFetch Team
        </p>

      </div>
    </div>
  </div>
  `;
};

module.exports = { exchangeRequestTemplate };
