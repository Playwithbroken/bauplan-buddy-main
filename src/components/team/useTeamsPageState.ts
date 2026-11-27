import { useEffect, useMemo, useState } from "react";
import type {
  Employee as EmployeeDialogType,
} from "@/components/teams/EmployeeProfileDialog";
import type { EmployeeSkillData } from "@/components/teams/SkillMatrixDialog";
import type { Equipment as EquipmentDlgType } from "@/components/resources/EquipmentProfileDialog";
import { mapEquipmentToDialog } from "@/components/team/teamPageHelpers";
import {
  resourceService,
  type Equipment as EquipmentType,
} from "@/services/ResourceService";
import { teamService, type TeamMember } from "@/services/TeamService";

export function useTeamsPageState() {
  const [activeTab, setActiveTab] = useState("employees");
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<string>("all");
  const [equipmentCategoryFilter, setEquipmentCategoryFilter] =
    useState<string>("all");
  const [equipmentStatusFilter, setEquipmentStatusFilter] =
    useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [inventory, setInventory] = useState<EquipmentType[]>([]);
  const [employees, setEmployees] = useState<TeamMember[]>([]);
  const [isEmployeeDialogOpen, setIsEmployeeDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<
    EmployeeDialogType | undefined
  >();
  const [isSkillMatrixOpen, setIsSkillMatrixOpen] = useState(false);
  const [isEquipmentDialogOpen, setIsEquipmentDialogOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<
    EquipmentDlgType | undefined
  >();
  const [isMaintenanceDialogOpen, setIsMaintenanceDialogOpen] = useState(false);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      const [, members] = await Promise.all([
        resourceService.refresh(),
        teamService.listMembers(),
      ]);
      setInventory(resourceService.listEquipment());
      setEmployees(members);
      setIsLoading(false);
    };
    void load();
  }, []);

  const allEquipment = inventory;
  const normalizedSearchTerm = searchTerm.toLowerCase();

  const filteredEmployees = useMemo(
    () =>
      employees.filter((employee) => {
        const matchesSearch =
          employee.name.toLowerCase().includes(normalizedSearchTerm) ||
          employee.role.toLowerCase().includes(normalizedSearchTerm) ||
          employee.department.toLowerCase().includes(normalizedSearchTerm);
        const matchesDepartment =
          departmentFilter === "all" || employee.department === departmentFilter;
        const matchesAvailability =
          availabilityFilter === "all" ||
          employee.availability === availabilityFilter;
        return matchesSearch && matchesDepartment && matchesAvailability;
      }),
    [
      availabilityFilter,
      departmentFilter,
      employees,
      normalizedSearchTerm,
    ],
  );

  const filteredEquipment = useMemo(
    () =>
      allEquipment.filter((equipment) => {
        const matchesSearch =
          equipment.name.toLowerCase().includes(normalizedSearchTerm) ||
          equipment.type.toLowerCase().includes(normalizedSearchTerm);
        const matchesCategory =
          equipmentCategoryFilter === "all" ||
          equipment.category === equipmentCategoryFilter;
        const matchesStatus =
          equipmentStatusFilter === "all" ||
          equipment.status === equipmentStatusFilter;
        return matchesSearch && matchesCategory && matchesStatus;
      }),
    [
      allEquipment,
      equipmentCategoryFilter,
      equipmentStatusFilter,
      normalizedSearchTerm,
    ],
  );

  const departments = useMemo(
    () => Array.from(new Set(employees.map((employee) => employee.department))),
    [employees],
  );

  const employeesForSkillMatrix: EmployeeSkillData[] = useMemo(
    () =>
      employees.map((employee) => ({
        id: employee.id,
        name: employee.name,
        department: employee.department,
        role: employee.role,
        skills: employee.skills
          .filter((skill) =>
            ["beginner", "intermediate", "advanced", "expert"].includes(
              skill.level,
            ),
          )
          .map((skill) => ({
            name: skill.name,
            level: skill.level as
              | "beginner"
              | "intermediate"
              | "advanced"
              | "expert",
          })),
      })),
    [employees],
  );

  const availableEmployees = useMemo(
    () => employees.filter((employee) => employee.availability === "available").length,
    [employees],
  );
  const busyEmployees = useMemo(
    () => employees.filter((employee) => employee.availability === "busy").length,
    [employees],
  );
  const availableEquipment = useMemo(
    () => allEquipment.filter((equipment) => equipment.status === "available").length,
    [allEquipment],
  );
  const equipmentInUse = useMemo(
    () => allEquipment.filter((equipment) => equipment.status === "in-use").length,
    [allEquipment],
  );

  const handleAddEmployee = () => {
    setSelectedEmployee(undefined);
    setIsEmployeeDialogOpen(true);
  };

  const handleEditEmployee = (employee: TeamMember) => {
    setSelectedEmployee(employee);
    setIsEmployeeDialogOpen(true);
  };

  const handleOpenSkillMatrix = () => {
    setIsSkillMatrixOpen(true);
  };

  const handleAddEquipment = () => {
    setSelectedEquipment(undefined);
    setIsEquipmentDialogOpen(true);
  };

  const handleEditEquipment = (equipment: EquipmentType) => {
    setSelectedEquipment(mapEquipmentToDialog(equipment));
    setIsEquipmentDialogOpen(true);
  };

  const handleOpenMaintenanceSchedule = () => {
    setIsMaintenanceDialogOpen(true);
  };

  const handleEmployeeSuccess = () => {
    console.log("Employee saved successfully");
  };

  const handleEquipmentSuccess = () => {
    console.log("Equipment saved successfully");
  };

  return {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    departmentFilter,
    setDepartmentFilter,
    availabilityFilter,
    setAvailabilityFilter,
    equipmentCategoryFilter,
    setEquipmentCategoryFilter,
    equipmentStatusFilter,
    setEquipmentStatusFilter,
    isLoading,
    employees,
    allEquipment,
    filteredEmployees,
    filteredEquipment,
    departments,
    isEmployeeDialogOpen,
    setIsEmployeeDialogOpen,
    selectedEmployee,
    isSkillMatrixOpen,
    setIsSkillMatrixOpen,
    isEquipmentDialogOpen,
    setIsEquipmentDialogOpen,
    selectedEquipment,
    isMaintenanceDialogOpen,
    setIsMaintenanceDialogOpen,
    employeesForSkillMatrix,
    availableEmployees,
    busyEmployees,
    availableEquipment,
    equipmentInUse,
    handleAddEmployee,
    handleEditEmployee,
    handleEmployeeSuccess,
    handleOpenSkillMatrix,
    handleAddEquipment,
    handleEditEquipment,
    handleEquipmentSuccess,
    handleOpenMaintenanceSchedule,
  };
}
