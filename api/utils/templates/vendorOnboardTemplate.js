const vendorOnboardTemplate = (name, email, password) => {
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
        <p style="font-size: 16px;">Hi <strong>${name}</strong>,</p>

        <p style="font-size: 15px; line-height: 1.6;">
          Your vendor account has been successfully created on
          <strong>laFetch</strong>! Below are your login credentials:
        </p>

        <div style="
          background-color: #f1f5f9;
          padding: 16px;
          border-radius: 8px;
          margin: 20px 0;
          font-size: 15px;
        ">
          <p style="margin: 0;"><strong>Email:</strong> ${email}</p>
          <p style="margin: 4px 0 0;"><strong>Password:</strong> ${password}</p>
        </div>

        <p style="font-size: 15px; line-height: 1.6;">
          Please log in to your vendor dashboard using the button below and
          make sure to <strong>upload your verification documents</strong> to get your account verified.
        </p>

        <div style="text-align: center; margin: 30px 0;">
          <a href="http://15.207.223.79:3000/"
            style="
              display: inline-block;
              background-color: #9810FA;
              color: white;
              text-decoration: none;
              padding: 12px 28px;
              border-radius: 8px;
              font-weight: 600;
              letter-spacing: 0.3px;
            ">
            Go to Vendor Dashboard
          </a>
        </div>

        <p style="font-size: 14px; color: #666;">
          If you did not expect this email, you can ignore it safely.
        </p>

        <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;" />

        <p style="font-size: 14px; color: #555; text-align: center;">
          — The laFetch Team
        </p>
      </div>
    </div>
  </div>
  `;
};

module.exports = {
  vendorOnboardTemplate,
};
