function normalizePlate(value) {
  if (typeof value !== 'string') return value;
  const compact = value.trim().toUpperCase().replace(/\s+/g, '');
  if (/^R[A-Z]{2}[0-9]{3}[A-Z]$/.test(compact)) {
    return `${compact.slice(0, 3)} ${compact.slice(3, 6)} ${compact.slice(6)}`;
  }
  return value.trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizePhone(value) {
  if (typeof value !== 'string' || !value.trim()) return value;
  let phone = value.trim().replace(/\s+/g, '');
  if (/^07\d{8}$/.test(phone)) phone = '+250' + phone.slice(1);
  if (/^2507\d{8}$/.test(phone)) phone = '+' + phone;
  return phone;
}

module.exports = { normalizePlate, normalizePhone };
