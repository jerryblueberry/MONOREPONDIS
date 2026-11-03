const forgetPasswordTemplate = (email, otp) => {
    return `
    <mjml>
        <mj-head>
            <mj-title>Reset Your Password - Aecus Care</mj-title>
            <mj-preview>Reset your password with the provided OTP code</mj-preview>
            <mj-font name="Poppins" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" />
            <mj-style>
                .header-gradient {
                    padding: 40px 0;
                    border-radius: 0 0 20px 20px;
                    animation: gradientShift 8s ease infinite;
                    background-size: 200% 200%;
                }
                .content-card {
                    background-color: #ffffff;
                    border-radius: 12px;
                    box-shadow: 0 5px 20px rgba(0,0,0,0.08);
                    margin: -50px 20px 0;
                    position: relative;
                    z-index: 2;
                    transition: transform 0.3s ease, box-shadow 0.3s ease;
                }
                .content-card:hover {
                    transform: translateY(-5px);
                    box-shadow: 0 8px 25px rgba(0,0,0,0.12);
                }
                .footer {
                    background-color: #f8fafc;
                    padding: 30px 0;
                    text-align: center;
                }
                .otp-box {
                    font-size: 28px;
                    letter-spacing: 8px;
                    font-weight: 700;
                    padding: 20px;
                    color: #007BFF;
                    text-align: center;
                    background-color: #f0f7ff;
                    border-radius: 12px;
                    border: 2px dashed #007BFF;
                    margin: 20px 0;
                    font-family: 'Courier New', monospace;
                    transition: all 0.3s ease;
                }
                .otp-box:hover {
                    background-color: #e1f0ff;
                    transform: scale(1.02);
                }
                .social-icons a {
                    display: inline-block;
                    margin: 0 8px;
                    transition: transform 0.3s ease;
                }
                .social-icons a:hover {
                    transform: translateY(-3px);
                }
                .divider {
                    border-top: 1px solid #e2e8f0;
                    margin: 25px 0;
                }
                .pulse {
                    animation: pulse 2s infinite;
                }
                /* Dark mode protection for logo */
                .logo-container {
                    background: white;
                    padding: 10px;
                    border-radius: 8px;
                    display: inline-block;
                }
                /* Prevent dark mode inversion */
                .logo-image {
                    filter: none !important;
                    mix-blend-mode: normal !important;
                }
                @keyframes gradientShift {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
                @keyframes pulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.05); }
                    100% { transform: scale(1); }
                }
                @media only screen and (max-width: 480px) {
                    .content-card {
                        margin: -30px 10px 0;
                    }
                    .header-gradient {
                        padding: 30px 0;
                    }
                    .otp-box {
                        font-size: 24px;
                        letter-spacing: 6px;
                        padding: 15px;
                    }
                }
                /* Dark mode specific fixes */
                @media (prefers-color-scheme: dark) {
                    .logo-image {
                        filter: none !important;
                        background: white !important;
                        padding: 5px !important;
                        border-radius: 4px !important;
                    }
                }
            </mj-style>
        </mj-head>
        <mj-body background-color="#f8fafc" width="600px">
            
            <!-- Header with Animated Gradient Background -->
            <mj-section css-class="header-gradient" padding="0">
                <mj-column>
                    <!-- Logo with dark mode protection -->
                    <mj-image 
                        width="380px"
                        src="https://res.cloudinary.com/dgsphdhns/image/upload/f_png,q_auto:best/v1751084227/AECUS_LOGO_zfwb16.png" 
                        alt="Aecus Care Logo"
                        align="center"
                        padding="0 0 10px 0"
                        css-class="logo-image">
                    </mj-image>
                    
                    <mj-text 
                        color="#ffffff" 
                        font-size="20px" 
                        font-weight="600" 
                        align="center"
                        font-family="Poppins, sans-serif"
                        padding="0 20px">
                        Password Reset Request
                    </mj-text>
                </mj-column>
            </mj-section>
            
            <!-- Main Content Card with Hover Effect -->
            <mj-wrapper css-class="content-card" padding="40px 30px">
                <mj-section padding="0">
                    <mj-column>
                        <mj-text 
                            font-size="24px" 
                            color="#2d3748" 
                            font-weight="700"
                            font-family="Poppins, sans-serif"
                            align="center"
                            padding="0 0 15px 0">
                            Reset Your Password
                        </mj-text>
                        
                        <mj-text 
                            font-size="16px" 
                            color="#4a5568" 
                            font-family="Poppins, sans-serif"
                            line-height="1.6"
                            padding="0 0 20px 0">
                            Hello there,
                        </mj-text>
                        
                        <mj-text 
                            font-size="16px" 
                            color="#4a5568" 
                            font-family="Poppins, sans-serif"
                            line-height="1.6"
                            padding="0 0 25px 0">
                            We received a request to reset your password for the email address <strong>${email}</strong>. Use the OTP code below to proceed with the password reset:
                        </mj-text>
                        
                        <!-- OTP Display with Enhanced Styling -->
                        <mj-text 
                            css-class="otp-box pulse"
                            font-family="Poppins, sans-serif"
                            align="center">
                            ${otp}
                        </mj-text>
                        
                        <!-- Security Notice -->
                        <mj-text 
                            font-size="15px" 
                            color="#4a5568" 
                            font-family="Poppins, sans-serif"
                            line-height="1.6"
                            padding="0 0 20px 0">
                            <strong>Important:</strong> This OTP code will expire in 10 minutes. If you didn't request a password reset, please ignore this email and your password will remain unchanged.
                        </mj-text>
                        
                        <!-- Divider -->
                        <mj-divider css-class="divider" border-width="1px" border-color="#e2e8f0" />
                        
                        <!-- Instructions -->
                        <mj-text 
                            font-size="15px" 
                            color="#4a5568" 
                            font-family="Poppins, sans-serif"
                            line-height="1.6"
                            padding="0 0 20px 0">
                            <strong>How to use this OTP:</strong><br>
                            1. Copy the OTP code above<br>
                            2. Go to the password reset page<br>
                            3. Enter the OTP code when prompted<br>
                            4. Create your new password
                        </mj-text>
                    </mj-column>
                </mj-section>
            </mj-wrapper>
            
            <!-- Footer -->
            <mj-section css-class="footer">
                <mj-column>
                    <!-- Social Icons with Hover Effects -->
                    <mj-text align="center" padding="0 0 15px 0" css-class="social-icons">
                        <a href="#" style="text-decoration: none;">
                            <img src="https://cdn-icons-png.flaticon.com/512/124/124010.png" width="24" alt="Facebook">
                        </a>
                        <a href="#" style="text-decoration: none;">
                            <img src="https://cdn-icons-png.flaticon.com/512/733/733579.png" width="24" alt="Twitter">
                        </a>
                        <a href="#" style="text-decoration: none;">
                            <img src="https://cdn-icons-png.flaticon.com/512/2111/2111463.png" width="24" alt="Instagram">
                        </a>
                        <a href="#" style="text-decoration: none;">
                            <img src="https://cdn-icons-png.flaticon.com/512/3536/3536505.png" width="24" alt="LinkedIn">
                        </a>
                    </mj-text>
                    
                    <!-- Contact Info -->
                    <mj-text 
                        font-size="14px" 
                        color="#718096" 
                        font-family="Poppins, sans-serif"
                        line-height="1.6"
                        align="center"
                        padding="0 0 15px 0">
                        <strong>Need help?</strong> Contact our support team:<br>
                        📞 +61 425170101 | ✉️ contact@aecuscare.com.au
                    </mj-text>
                    
                    <!-- Copyright -->
                    <mj-text 
                        font-size="12px" 
                        color="#a0aec0" 
                        font-family="Poppins, sans-serif"
                        align="center">
                        © ${new Date().getFullYear()} Aecus Care. All rights reserved.<br>
                        Equal Care, Stronger Community
                    </mj-text>
                </mj-column>
            </mj-section>
        </mj-body>
    </mjml>
    `;
};

module.exports = { forgetPasswordTemplate };
  