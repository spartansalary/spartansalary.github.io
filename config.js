/* Configuración de la web. API: la URL /exec de la implementación de Apps Script. */
window.SS_CFG = {
  API: 'https://script.google.com/macros/s/AKfycbwYsnJ00ZuW7uGA8dr-Gp5Pmi1aS4TPbTSB1dBQhWnncWekgzszGeNElFX97hETrTkIkA/exec',   // ej.: 'https://script.google.com/macros/s/XXXXXXXX/exec'
  // Firebase (solo notificaciones): el mismo proyecto que Spartan Finance. En Apps Script hace falta la propiedad FCM_SERVICE_ACCOUNT.
  FCM: { apiKey: 'AIzaSyA2GU8PUfUAf7rQwfDAYDXEmg5oXLQBxPI', authDomain: 'spartan-finance-b4844.firebaseapp.com', projectId: 'spartan-finance-b4844', messagingSenderId: '654316087499', appId: '1:654316087499:web:a20a10972b43dbb0b5134e' },
  FCM_VAPID: 'BA7dpCMr8wdZrGefnlisd20fIeNPLOEKHjRTLCtuiChSv_N7HtNwAoGBp1rUZCKnz71AW6pSCITv4ysBzfapYcQ',
  VERSION: '1.10.0'
};
