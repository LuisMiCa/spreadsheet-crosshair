// Shared launcher destinations for the UI and background tab creation.
const WorkbookServices = Object.freeze([
  { provider: 'cryptpad', name: 'open_cryptpad', description: 'cryptpad_description', image: 'cryptpad.png', url: 'https://cryptpad.fr/drive/' },
  { provider: 'excel', name: 'open_excel', image: 'excel.svg', url: 'https://excel.cloud.microsoft/' },
  { provider: 'sheets', name: 'open_sheets', description: 'sheets_description', image: 'sheets.svg', url: 'https://docs.google.com/spreadsheets/' },
  { provider: 'onlyoffice', name: 'open_onlyoffice', description: 'onlyoffice_description', image: 'onlyoffice.ico', url: 'https://docspace-osgjh8.onlyoffice.com/dashboard' },
  { provider: 'wps', name: 'open_wps', description: 'wps_description', image: 'wps.png', url: 'https://drive.wps.com/' },
  { provider: 'zoho', name: 'open_zoho', description: 'zoho_description', image: 'zoho.ico', url: 'https://sheet.zoho.com/' },
].map(service => Object.freeze(service)))
