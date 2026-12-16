export const limits = {
  displayName: 100, visitorName: 100, contactNumber: 40, organisation: 120,
  host: 120, purpose: 500, rejectionReason: 300,
  minimumDuration: 15, maximumDuration: 480,
};

export function visitFields(values) {
  const fields = {};
  for (const field of ['visitorName', 'contactNumber', 'organisation', 'host', 'purpose']) {
    const raw = values[field];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if ((raw != null && typeof raw !== 'string') || value.length > limits[field]
        || (!value && ['visitorName', 'host', 'purpose'].includes(field))) {
      throw Object.assign(new Error('Check the visit details and field lengths.'), { code: 'accessflow/invalid-details' });
    }
    fields[field] = value;
  }
  if (values.expectedMinutes != null) {
    const minutes = values.expectedMinutes;
    if (!Number.isInteger(minutes) || minutes < limits.minimumDuration || minutes > limits.maximumDuration) {
      throw Object.assign(new Error('Enter a whole visit duration between 15 and 480 minutes.'), { code: 'accessflow/invalid-details' });
    }
    fields.expectedMinutes = minutes;
  }
  return fields;
}
