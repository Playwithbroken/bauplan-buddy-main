import { useState } from "react";

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
}

const initialUsers: AdminUserRecord[] = [
  {
    id: "u-1001",
    name: "Admin User",
    email: "admin@bauplan.local",
    role: "admin",
  },
  {
    id: "u-1002",
    name: "Projektleiterin",
    email: "project@bauplan.local",
    role: "project",
  },
  {
    id: "u-1003",
    name: "Einkauf",
    email: "procurement@bauplan.local",
    role: "procurement",
  },
];

export function useUserManagementState() {
  const [editUser, setEditUser] = useState<AdminUserRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<AdminUserRecord[]>(initialUsers);

  const startEdit = (user: AdminUserRecord) => {
    setEditUser(user);
    setOpen(true);
  };

  const handleSave = () => {
    if (!editUser) {
      return;
    }

    setUsers((current) =>
      current.map((user) => (user.id === editUser.id ? editUser : user))
    );
    setOpen(false);
  };

  const updateEditUser = (patch: Partial<AdminUserRecord>) => {
    setEditUser((current) => (current ? { ...current, ...patch } : current));
  };

  return {
    editUser,
    open,
    users,
    setOpen,
    startEdit,
    handleSave,
    updateEditUser,
  };
}
