module.exports = {
  apps: [
    {
      name: 'juan-diagnosis',
      cwd: './backend',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3008,
        ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '2580',
        SESSION_SECRET: process.env.SESSION_SECRET || 'f739f5ec3a232a24152d19b36fc28a2195a245697a9e43e9effea7515a2a9b78',
      },
      out_file: './logs/out.log',
      error_file: './logs/err.log',
      merge_logs: true,
      time: true,
    },
  ],
};
