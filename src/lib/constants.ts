export const HOSTELS = [
  'Vishwakarma', 'Meera', 'Gandhi', 'Krishna', 'Ram', 'Shankar',
  'Vyas', 'Budh', 'Malviya', 'Bhagirath', 'Ashok', 'Rana Pratap', 'SR', 'CVR'
];

export const AUTHORITY_ROLES = [
  'Warden', 'Chief Warden', 'Caretaker', 'Plumber',
  'Electrician', 'Carpenter', 'IPC Operator', 'SWD Dean', 'BITS Admin'
];

export const COMPLAINT_CATEGORIES = [
  'Electrical', 'Plumbing', 'Carpentry', 'Cleaning',
  'Internet/WiFi', 'Furniture', 'Safety', 'Other'
];

export const COMPLAINT_STATUS = {
  PENDING: 'pending',
  IN_PROGRESS: 'in-progress',
  RESOLVED: 'resolved',
} as const;
