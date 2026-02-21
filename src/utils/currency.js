const THB_TO_INR = 2.92;

export function formatCurrency(amountTHB, targetCurrency = 'INR') {
  if (targetCurrency === 'INR') {
    return (amountTHB * THB_TO_INR).toFixed(2);
  }
  return amountTHB.toFixed(2);
}

export function convertToINR(amountTHB) {
  return amountTHB * THB_TO_INR;
}

export function convertToTHB(amountINR) {
  return amountINR / THB_TO_INR;
}
