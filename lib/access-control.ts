export const ROLES = ["school_admin", "principal", "accountant", "teacher", "receptionist"] as const;
export type Role = (typeof ROLES)[number];
export const MODULES = ["dashboard", "students", "admissions", "examinations", "fees", "staff", "notices", "reports", "certificates", "hostel", "attendance", "users", "settings"] as const;
export type ModuleKey = (typeof MODULES)[number];
export type PermissionSet = Partial<Record<ModuleKey, boolean>>;
export const ROLE_DEFAULTS: Record<Role, PermissionSet> = {
  school_admin: Object.fromEntries(MODULES.map((key) => [key, true])),
  principal: { dashboard:true, students:true, admissions:true, examinations:true, fees:true, staff:true, notices:true, reports:true, certificates:true, hostel:true, attendance:true, users:false, settings:false },
  accountant: { dashboard:true, students:true, admissions:false, examinations:false, fees:true, staff:false, notices:true, reports:true, certificates:false, hostel:false, attendance:false, users:false, settings:false },
  teacher: { dashboard:true, students:true, admissions:false, examinations:true, fees:false, staff:false, notices:true, reports:false, certificates:false, hostel:false, attendance:true, users:false, settings:false },
  receptionist: { dashboard:true, students:true, admissions:true, examinations:false, fees:false, staff:false, notices:true, reports:false, certificates:true, hostel:false, attendance:false, users:false, settings:false },
};
