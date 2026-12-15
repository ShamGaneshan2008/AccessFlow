export const limits = {
  displayName: 100, visitorName: 100, contactNumber: 40, organisation: 120,
  host: 120, purpose: 500, rejectionReason: 300,
};

export function visitFields(values) {
  const fields = {};
  for (const field of ['visitorName', 'contactNumber', 'organisation', 'host', 'purpose']) {
    const value = values[field]?.trim() ?? '';
    if (value.length > limits[field] || (!value && ['visitorName', 'host', 'purpose'].includes(field))) {
      throw Object.assign(new Error('Check the visit details and field lengths.'), { code: 'accessflow/invalid-details' });
    }
    fields[field] = value;
  }
  return fields;
}
