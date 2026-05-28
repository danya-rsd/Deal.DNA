/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure jsPDF and jspdf-autotable are treated as client-only
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Prevent jsPDF from being bundled server-side
      config.externals = config.externals || [];
      config.externals.push("jspdf", "jspdf-autotable");
    }
    return config;
  },
};

module.exports = nextConfig;
