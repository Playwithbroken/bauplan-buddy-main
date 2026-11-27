import { useEffect, useState } from "react";
import MessagingService from "@/services/messagingService";

export function useChatPageState() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState(0);
  const [totalRooms, setTotalRooms] = useState(0);
  const [activeRooms, setActiveRooms] = useState(0);

  useEffect(() => {
    MessagingService.initialize("current-user");

    const updateStats = () => {
      const rooms = MessagingService.getRooms();
      const unread = MessagingService.getUnreadCount();

      setTotalRooms(rooms.length);
      setUnreadCount(unread);

      const now = new Date();
      const active = rooms.filter((room) => {
        const diff = now.getTime() - room.lastActivity.getTime();
        return diff < 24 * 60 * 60 * 1000;
      }).length;
      setActiveRooms(active);

      const allParticipants = rooms.flatMap((room) => room.participants);
      const uniqueOnlineUsers = new Set(
        allParticipants
          .filter((participant) => participant.isOnline)
          .map((participant) => participant.userId),
      ).size;
      setOnlineUsers(uniqueOnlineUsers);
    };

    updateStats();

    const unsubscribe = MessagingService.onRoomsUpdate(updateStats);

    return () => {
      unsubscribe();
    };
  }, []);

  const createProjectRoom = () => {
    const projectRooms = [
      "Renovierung Berlin",
      "Neubau München",
      "Sanierung Hamburg",
    ];
    const randomProject =
      projectRooms[Math.floor(Math.random() * projectRooms.length)];

    MessagingService.createRoom(
      randomProject,
      "project",
      ["user-002", "user-003"],
      `proj-${Date.now()}`,
    );

    return randomProject;
  };

  const createTeamRoom = () => {
    const teamNames = ["Team Beta", "Team Gamma", "Team Delta"];
    const randomTeam = teamNames[Math.floor(Math.random() * teamNames.length)];

    MessagingService.createRoom(
      randomTeam,
      "team",
      ["user-004", "user-005"],
      undefined,
      `team-${Date.now()}`,
    );

    return randomTeam;
  };

  return {
    unreadCount,
    onlineUsers,
    totalRooms,
    activeRooms,
    createProjectRoom,
    createTeamRoom,
  };
}
