"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  getUsers,
  updateUserRole,
  createMission,
  getMissions,
  createQuest,
  getAdminQuests,
  getTenants,
  getTenantsWithDetails,
  getAdminDepartures,
  createTenant,
  assignModeratorToTenant,
  type TenantWithDetails,
} from "./actions";
import {
  Shield,
  Users,
  Target,
  MapPin,
  Route,
  Crown,
  UserCheck,
  UserCog,
  Compass,
  Plus,
  Save,
  Building2,
} from "lucide-react";
import QuestTypeConfigForm, {
  createInitialQuestConfig,
} from "@/components/admin/QuestTypeConfigForm";
import ImageUploadField from "@/components/admin/ImageUploadField";
import { buildQuestDataPayload } from "@/lib/quest/buildQuestDataPayload";
import AdminQuestList from "@/components/admin/AdminQuestList";
import type { AdminQuestRow } from "@/lib/quest/questAdminTypes";
import {
  DEFAULT_QUEST_CONFIG,
  validateQuestConfig,
  type AdminQuestExecutionType,
  type QuestConfigDraft,
} from "@/lib/quest/questAdminTypes";

const roleColors: Record<string, string> = {
  admin: "bg-red-500/20 text-red-400 border-red-500/30",
  moderator: "bg-nomad-ember/20 text-nomad-ember border-nomad-ember/30",
  guide: "bg-nomad-sky/20 text-nomad-sky border-nomad-sky/30",
  tourist: "bg-nomad-surface text-nomad-muted border-nomad-line",
  user: "bg-nomad-surface text-nomad-muted border-nomad-line",
};

const roleIcons: Record<string, typeof Crown> = {
  admin: Crown,
  moderator: UserCog,
  guide: UserCheck,
  tourist: Compass,
  user: Compass,
};

export default function Admin() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "companies" | "users" | "missions" | "quests" | "departures"
  >("companies");

  // Data states
  const [users, setUsers] = useState<any[]>([]);
  const [tenants, setTenants] = useState<TenantWithDetails[]>([]);
  const [missions, setMissions] = useState<any[]>([]);
  const [departures, setDepartures] = useState<
    {
      id: string;
      room_code: string;
      status: string;
      trip_title: string;
      company_name: string;
      guide_name: string;
      created_at: string;
    }[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({});
  const [selectedTenants, setSelectedTenants] = useState<Record<string, string>>({});
  const [newCompanyName, setNewCompanyName] = useState("");
  const [assignModerator, setAssignModerator] = useState({ profileId: "", tenantId: "" });

  // Form states
  const [missionForm, setMissionForm] = useState({ title: "", description: "", imageUrl: "", xpReward: 100, latitude: 47.92, longitude: 106.92, radiusMeters: 50 });
  const [questForm, setQuestForm] = useState({
    title: "",
    description: "",
    imageUrl: "",
    executionType: "QUIZ" as AdminQuestExecutionType,
    pointReward: 50,
    difficulty: "easy",
    isCasual: true,
    missionId: "",
    config: createInitialQuestConfig(),
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [adminQuests, setAdminQuests] = useState<AdminQuestRow[]>([]);
  const [questsLoading, setQuestsLoading] = useState(false);

  const loadQuests = async () => {
    setQuestsLoading(true);
    try {
      setAdminQuests(await getAdminQuests());
    } catch (err: any) {
      toast.error("Failed to load quests: " + err.message);
    } finally {
      setQuestsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "quests") void loadQuests();
  }, [activeTab]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [uData, tData, mData, dData] = await Promise.all([
        getUsers(),
        getTenantsWithDetails(),
        getMissions(),
        getAdminDepartures(),
      ]);
      setUsers(uData || []);
      setTenants(tData || []);
      setMissions(mData || []);
      setDepartures(dData || []);
    } catch (err: any) {
      toast.error("Failed to load admin data: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRoleUpdate = async (userId: string, currentRole: string) => {
    const newRole = selectedRoles[userId] || currentRole;
    if (newRole === currentRole) return;

    const needsTenant = newRole === "moderator";
    const tenantId = needsTenant
      ? selectedTenants[userId] || users.find((u) => u.id === userId)?.tenant_id
      : null;
    if (needsTenant && !tenantId) {
      toast.error("Select a travel company for moderator role.");
      return;
    }

    try {
      await updateUserRole(userId, newRole, tenantId ?? null);
      toast.success("Role updated successfully!");
      const tenantName = tenants.find((t) => t.id === tenantId)?.name ?? null;
      setUsers(
        users.map((u) =>
          u.id === userId
            ? {
                ...u,
                role: newRole === "user" ? "tourist" : newRole,
                tenant_id: needsTenant ? tenantId : null,
                tenant_name: needsTenant ? tenantName : null,
              }
            : u,
        ),
      );
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCreateCompany = async () => {
    if (!newCompanyName.trim()) return toast.error("Company name is required");
    setIsSubmitting(true);
    try {
      const created = await createTenant(newCompanyName);
      toast.success(`Company "${created.name}" created`);
      setNewCompanyName("");
      const tData = await getTenantsWithDetails();
      setTenants(tData || []);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignModerator = async () => {
    if (!assignModerator.profileId || !assignModerator.tenantId) {
      return toast.error("Select a user and company");
    }
    setIsSubmitting(true);
    try {
      await assignModeratorToTenant(
        assignModerator.profileId,
        assignModerator.tenantId,
      );
      toast.success("Moderator assigned to company");
      setAssignModerator({ profileId: "", tenantId: "" });
      const uData = await getUsers();
      setUsers(uData || []);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateMission = async () => {
    if (!missionForm.title || !missionForm.latitude || !missionForm.longitude) return toast.error("Title and Coordinates are required");
    setIsSubmitting(true);
    try {
      await createMission(missionForm);
      toast.success("Mission created successfully!");
      setMissionForm({ title: "", description: "", imageUrl: "", xpReward: 100, latitude: 47.92, longitude: 106.92, radiusMeters: 50 });
      // reload missions
      const mData = await getMissions();
      setMissions(mData || []);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecutionTypeChange = (executionType: AdminQuestExecutionType) => {
    setQuestForm((prev) => ({
      ...prev,
      executionType,
      config: structuredClone(DEFAULT_QUEST_CONFIG),
    }));
  };

  const handleCreateQuest = async () => {
    if (!questForm.title.trim()) return toast.error("Title is required");
    if (!questForm.isCasual && !questForm.missionId) {
      return toast.error("Select a mission for location-locked quests");
    }

    const validationError = validateQuestConfig(questForm.executionType, questForm.config);
    if (validationError) return toast.error(validationError);

    setIsSubmitting(true);
    try {
      const built = await buildQuestDataPayload(questForm.executionType, questForm.config);
      await createQuest({
        title: questForm.title,
        description: questForm.description,
        imageUrl: questForm.imageUrl || null,
        dbType: built.dbType,
        pointReward: questForm.pointReward,
        difficulty: questForm.difficulty,
        isCasual: questForm.isCasual,
        missionId: questForm.missionId || null,
        questData: built.questData,
        validationCode: built.validationCode,
        answer: built.answer ?? null,
      });
      toast.success("Quest created successfully!");
      void loadQuests();
      setQuestForm({
        title: "",
        description: "",
        imageUrl: "",
        executionType: "QUIZ",
        pointReward: 50,
        difficulty: "easy",
        isCasual: true,
        missionId: "",
        config: createInitialQuestConfig(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create quest";
      console.error("Admin createQuest failed:", err);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-nomad-bg">
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
            <Shield className="w-6 h-6 text-nomad-lime" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-nomad-muted">
            Manage users, missions, quests, and companies. Live departures are created in Moderator → Rooms.
          </p>
        </div>

        {/* Tabs Navigation */}
        <div className="flex space-x-2 overflow-x-auto mb-6 bg-nomad-surface/50 p-1 rounded-xl">
          <Button
            variant="ghost"
            onClick={() => setActiveTab("companies")}
            className={`flex-1 rounded-lg text-sm font-semibold whitespace-nowrap ${
              activeTab === "companies"
                ? "bg-nomad-bg text-nomad-lime shadow-sm"
                : "text-nomad-muted hover:text-white"
            }`}
          >
            <Building2 className="w-4 h-4 mr-2" /> Companies
          </Button>
          <Button
            variant="ghost"
            onClick={() => setActiveTab("users")}
            className={`flex-1 rounded-lg text-sm font-semibold ${
              activeTab === "users" ? "bg-nomad-bg text-nomad-lime shadow-sm" : "text-nomad-muted hover:text-white"
            }`}
          >
            <Users className="w-4 h-4 mr-2" /> Users
          </Button>
          <Button
            variant="ghost"
            onClick={() => setActiveTab("missions")}
            className={`flex-1 rounded-lg text-sm font-semibold ${
              activeTab === "missions" ? "bg-nomad-bg text-nomad-lime shadow-sm" : "text-nomad-muted hover:text-white"
            }`}
          >
            <MapPin className="w-4 h-4 mr-2" /> Missions
          </Button>
          <Button
            variant="ghost"
            onClick={() => setActiveTab("quests")}
            className={`flex-1 rounded-lg text-sm font-semibold ${
              activeTab === "quests" ? "bg-nomad-bg text-nomad-lime shadow-sm" : "text-nomad-muted hover:text-white"
            }`}
          >
            <Target className="w-4 h-4 mr-2" /> Quests
          </Button>
          <Button
            variant="ghost"
            onClick={() => setActiveTab("departures")}
            className={`flex-1 rounded-lg text-sm font-semibold ${
              activeTab === "departures" ? "bg-nomad-bg text-nomad-lime shadow-sm" : "text-nomad-muted hover:text-white"
            }`}
          >
            <Route className="w-4 h-4 mr-2" /> Departures
          </Button>
        </div>

        {/* Tab Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-nomad-lime"></div>
          </div>
        ) : (
          <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line overflow-hidden p-6">

            {/* COMPANIES TAB */}
            {activeTab === "companies" && (
              <div className="space-y-8">
                <div className="max-w-2xl">
                  <h2 className="text-xl font-bold text-white mb-2">Travel companies (tenants)</h2>
                  <p className="text-sm text-nomad-muted mb-4">
                    Create a company, assign a moderator (e.g. Central Mongolia → their moderator
                    owns trips, rooms, and company profile on the marketplace).
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={newCompanyName}
                      onChange={(e) => setNewCompanyName(e.target.value)}
                      placeholder="Company name"
                      className="bg-nomad-bg border-nomad-line text-white"
                    />
                    <Button
                      onClick={handleCreateCompany}
                      disabled={isSubmitting}
                      className="bg-nomad-lime text-nomad-bg font-bold shrink-0"
                    >
                      <Plus className="w-4 h-4 mr-1" /> Create
                    </Button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-nomad-muted mb-3">
                    All companies ({tenants.length})
                  </h3>
                  {tenants.length === 0 ? (
                    <p className="text-sm text-nomad-muted">No companies yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {tenants.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-nomad-line bg-nomad-bg p-4"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-lg bg-nomad-surface border border-nomad-line overflow-hidden flex items-center justify-center shrink-0">
                              {t.logo_url ? (
                                <img
                                  src={t.logo_url}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Building2 className="w-5 h-5 text-nomad-muted" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="font-bold text-white">{t.name}</h4>
                              {t.location && (
                                <p className="text-xs text-nomad-muted mt-0.5">{t.location}</p>
                              )}
                              {t.description && (
                                <p className="text-sm text-nomad-muted mt-2 line-clamp-2">
                                  {t.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-nomad-line space-y-2 text-sm">
                            <div>
                              <span className="text-nomad-muted text-xs uppercase tracking-wide">
                                Moderator
                              </span>
                              {t.moderators.length === 0 ? (
                                <p className="text-nomad-ember mt-1">Not assigned yet</p>
                              ) : (
                                <ul className="mt-1 space-y-1">
                                  {t.moderators.map((m) => (
                                    <li key={m.id} className="text-white">
                                      {m.full_name ?? "Unnamed"}{" "}
                                      <span className="text-nomad-muted text-xs">
                                        {m.email ? `· ${m.email}` : ""}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div className="flex gap-4 text-xs text-nomad-muted">
                              <span>{t.published_trip_count} published tours</span>
                              <span>{t.guide_count} guides</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-nomad-bg pt-6 max-w-2xl">
                  <h3 className="text-lg font-bold text-white mb-2">Assign company moderator</h3>
                  <div className="space-y-3">
                    <select
                      value={assignModerator.profileId}
                      onChange={(e) =>
                        setAssignModerator({ ...assignModerator, profileId: e.target.value })
                      }
                      className="w-full h-10 bg-nomad-bg text-white rounded-md border border-nomad-line px-3"
                    >
                      <option value="">Select user…</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name ?? u.email ?? u.id} ({u.role})
                        </option>
                      ))}
                    </select>
                    <select
                      value={assignModerator.tenantId}
                      onChange={(e) =>
                        setAssignModerator({ ...assignModerator, tenantId: e.target.value })
                      }
                      className="w-full h-10 bg-nomad-bg text-white rounded-md border border-nomad-line px-3"
                    >
                      <option value="">Select company…</option>
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      onClick={handleAssignModerator}
                      disabled={isSubmitting}
                      className="w-full bg-nomad-ember text-nomad-bg font-bold"
                    >
                      Assign as moderator
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* USERS TAB */}
            {activeTab === "users" && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-nomad-bg">
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">User</th>
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">Email</th>
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">Company</th>
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">Current Role</th>
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">Change Role</th>
                      <th className="text-left p-3 text-xs text-nomad-muted font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const RoleIcon = roleIcons[u.role] ?? Compass;
                      const effectiveRole =
                        selectedRoles[u.id] ?? (u.role === "user" ? "tourist" : u.role);
                      const showTenantPicker = effectiveRole === "moderator";
                      const guideRoleNote = effectiveRole === "guide";
                      return (
                        <tr key={u.id} className="border-b border-nomad-bg/50 hover:bg-nomad-bg/30">
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <img src={u.avatar_url ?? "/rank-nomad.png"} alt="" className="w-8 h-8 rounded-full object-cover" />
                              <span className="text-sm text-white">{u.full_name ?? "Unnamed"}</span>
                            </div>
                          </td>
                          <td className="p-3"><span className="text-sm text-nomad-muted">{u.email}</span></td>
                          <td className="p-3">
                            <span className="text-sm text-nomad-muted">{u.tenant_name ?? "—"}</span>
                          </td>
                          <td className="p-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${roleColors[u.role] ?? roleColors.user}`}>
                              <RoleIcon className="w-3 h-3" /> {u.role}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-col gap-1">
                              <select
                                value={selectedRoles[u.id] ?? (u.role === "user" ? "tourist" : u.role)}
                                onChange={(e) =>
                                  setSelectedRoles({ ...selectedRoles, [u.id]: e.target.value })
                                }
                                className="bg-nomad-bg text-white text-sm rounded-lg px-2 py-1 border border-nomad-line focus:border-nomad-lime outline-none"
                              >
                                <option value="tourist">Tourist</option>
                                <option value="guide">Guide</option>
                                <option value="moderator">Moderator</option>
                                <option value="admin">Admin</option>
                              </select>
                              {showTenantPicker && (
                                <select
                                  value={selectedTenants[u.id] ?? u.tenant_id ?? ""}
                                  onChange={(e) =>
                                    setSelectedTenants({
                                      ...selectedTenants,
                                      [u.id]: e.target.value,
                                    })
                                  }
                                  className="bg-nomad-bg text-white text-xs rounded-lg px-2 py-1 border border-nomad-line outline-none"
                                >
                                  <option value="">Company…</option>
                                  {tenants.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {guideRoleNote && (
                                <span className="text-[10px] text-nomad-muted">
                                  Unassigned guide — company links via moderator hire + guide confirm
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <Button
                              size="sm"
                              onClick={() => handleRoleUpdate(u.id, u.role)}
                              disabled={(selectedRoles[u.id] ?? u.role) === u.role}
                              className="bg-nomad-lime hover:bg-nomad-lime/90 text-nomad-bg h-7 text-xs"
                            >
                              Update
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* MISSIONS TAB */}
            {activeTab === "missions" && (
              <div className="max-w-xl mx-auto">
                <h2 className="text-xl font-bold text-white mb-4">Create New Mission (Physical Checkpoint)</h2>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm text-nomad-muted">Mission Title</label>
                    <Input value={missionForm.title} onChange={e => setMissionForm({...missionForm, title: e.target.value})} className="bg-nomad-bg border-nomad-line text-white mt-1" />
                  </div>
                  <div>
                    <label className="text-sm text-nomad-muted">Description</label>
                    <textarea value={missionForm.description} onChange={e => setMissionForm({...missionForm, description: e.target.value})} className="w-full rounded-md bg-nomad-bg border border-nomad-line text-white p-2 mt-1 min-h-[100px]" />
                  </div>
                  <ImageUploadField
                    label="Mission Image"
                    folder="missions"
                    value={missionForm.imageUrl}
                    onChange={(url) => setMissionForm({ ...missionForm, imageUrl: url })}
                  />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="text-sm text-nomad-muted">XP Reward</label>
                      <Input type="number" value={missionForm.xpReward} onChange={e => setMissionForm({...missionForm, xpReward: parseInt(e.target.value) || 0})} className="bg-nomad-bg border-nomad-line text-white mt-1" />
                    </div>
                    <div>
                      <label className="text-sm text-nomad-muted">Latitude</label>
                      <Input type="number" step="0.000001" value={missionForm.latitude} onChange={e => setMissionForm({...missionForm, latitude: parseFloat(e.target.value) || 0})} className="bg-nomad-bg border-nomad-line text-white mt-1" />
                    </div>
                    <div>
                      <label className="text-sm text-nomad-muted">Longitude</label>
                      <Input type="number" step="0.000001" value={missionForm.longitude} onChange={e => setMissionForm({...missionForm, longitude: parseFloat(e.target.value) || 0})} className="bg-nomad-bg border-nomad-line text-white mt-1" />
                    </div>
                    <div>
                      <label className="text-sm text-nomad-muted">Radius (meters)</label>
                      <Input type="number" value={missionForm.radiusMeters} onChange={e => setMissionForm({...missionForm, radiusMeters: parseInt(e.target.value) || 0})} className="bg-nomad-bg border-nomad-line text-white mt-1" />
                    </div>
                  </div>
                  <Button onClick={handleCreateMission} disabled={isSubmitting} className="w-full bg-nomad-sky text-nomad-bg font-bold mt-4">
                    {isSubmitting ? <span className="inline-flex items-center gap-2"><span className="w-4 h-4 border-2 border-nomad-bg/30 border-t-nomad-bg rounded-full animate-spin" /> Creating...</span> : <><Plus className="w-4 h-4 mr-2" /> Create Mission</>}
                  </Button>
                </div>
              </div>
            )}

            {/* QUESTS TAB */}
            {activeTab === "quests" && (
              <div className="max-w-xl mx-auto">
                <h2 className="text-xl font-bold text-white mb-1">Create New Quest</h2>
                <p className="text-sm text-nomad-muted mb-4">
                  Config maps directly to offline execution engine (`quest_data` JSON).
                </p>
                <div className="space-y-4 rounded-2xl border border-nomad-line bg-nomad-surface/40 p-5">
                  <div>
                    <label className="text-sm text-nomad-muted">Quest Title</label>
                    <Input
                      value={questForm.title}
                      onChange={(e) => setQuestForm({ ...questForm, title: e.target.value })}
                      className="bg-nomad-bg border-nomad-line text-white mt-1 focus-visible:ring-nomad-lime/40"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-nomad-muted">Description</label>
                    <textarea
                      value={questForm.description}
                      onChange={(e) =>
                        setQuestForm({ ...questForm, description: e.target.value })
                      }
                      className="w-full rounded-md bg-nomad-bg border border-nomad-line text-white p-2 mt-1 min-h-[80px] focus:outline-none focus:border-nomad-lime/50"
                    />
                  </div>
                  <ImageUploadField
                    label="Quest Image"
                    folder="quests"
                    value={questForm.imageUrl}
                    onChange={(url) => setQuestForm({ ...questForm, imageUrl: url })}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm text-nomad-muted">Execution Type</label>
                      <select
                        value={questForm.executionType}
                        onChange={(e) =>
                          handleExecutionTypeChange(e.target.value as AdminQuestExecutionType)
                        }
                        className="w-full h-10 mt-1 bg-nomad-bg text-white rounded-md border border-nomad-line px-3 focus:outline-none focus:border-nomad-lime/50"
                      >
                        <option value="PHOTO">PHOTO</option>
                        <option value="AUDIO">AUDIO</option>
                        <option value="QR_SCAN">QR_SCAN</option>
                        <option value="QUIZ">QUIZ</option>
                        <option value="CHOICE">CHOICE</option>
                        <option value="TIME_BOUND">TIME_BOUND</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-nomad-muted">Points</label>
                      <Input
                        type="number"
                        min={0}
                        value={questForm.pointReward}
                        onChange={(e) =>
                          setQuestForm({
                            ...questForm,
                            pointReward: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="bg-nomad-bg border-nomad-line text-white mt-1 focus-visible:ring-nomad-lime/40"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-nomad-muted">Difficulty</label>
                      <select
                        value={questForm.difficulty}
                        onChange={(e) =>
                          setQuestForm({ ...questForm, difficulty: e.target.value })
                        }
                        className="w-full h-10 mt-1 bg-nomad-bg text-white rounded-md border border-nomad-line px-3 focus:outline-none focus:border-nomad-lime/50"
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <label className="text-sm text-white flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={questForm.isCasual}
                        onChange={(e) =>
                          setQuestForm({ ...questForm, isCasual: e.target.checked })
                        }
                        className="w-4 h-4 accent-nomad-lime"
                      />
                      Casual quest (global)
                    </label>
                    {!questForm.isCasual && (
                      <div className="flex-1">
                        <select
                          value={questForm.missionId}
                          onChange={(e) =>
                            setQuestForm({ ...questForm, missionId: e.target.value })
                          }
                          className="w-full h-10 bg-nomad-bg text-white rounded-md border border-nomad-line px-3 focus:outline-none focus:border-nomad-lime/50"
                        >
                          <option value="">Select linked mission…</option>
                          {missions.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <QuestTypeConfigForm
                    executionType={questForm.executionType}
                    config={questForm.config}
                    onChange={(config: QuestConfigDraft) =>
                      setQuestForm({ ...questForm, config })
                    }
                  />

                  <Button
                    onClick={handleCreateQuest}
                    disabled={isSubmitting}
                    className="w-full bg-nomad-lime hover:bg-nomad-lime text-nomad-bg font-bold mt-2"
                  >
                    {isSubmitting ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="w-4 h-4 border-2 border-nomad-bg/30 border-t-nomad-bg rounded-full animate-spin" />
                        Creating…
                      </span>
                    ) : (
                      <>
                        <Save className="w-4 h-4 mr-2" /> Create Quest
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
            {activeTab === "quests" && (
              <div className="mt-6">
                <AdminQuestList quests={adminQuests} loading={questsLoading} />
              </div>
            )}

            {/* DEPARTURES TAB (rooms — read-only for admin) */}
            {activeTab === "departures" && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-white">Live departures (rooms)</h2>
                    <p className="text-sm text-nomad-muted mt-1">
                      Moderators create rooms from trip templates and share{" "}
                      <span className="font-mono text-nomad-lime">room_code</span> with tourists.
                      Legacy <span className="line-through">sessions</span> / invite codes are retired.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-nomad-lime/40 text-nomad-lime"
                    onClick={() => router.push("/moderator/rooms")}
                  >
                    Open Moderator Rooms →
                  </Button>
                </div>
                {departures.length === 0 ? (
                  <p className="text-nomad-muted text-sm py-8 text-center">
                    No rooms yet. Assign a company moderator and create rooms from a trip template.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-nomad-line">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-nomad-bg text-nomad-muted uppercase text-xs">
                        <tr>
                          <th className="px-4 py-3">Code</th>
                          <th className="px-4 py-3">Trip</th>
                          <th className="px-4 py-3">Company</th>
                          <th className="px-4 py-3">Guide</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {departures.map((d) => (
                          <tr key={d.id} className="border-t border-nomad-line text-white">
                            <td className="px-4 py-3 font-mono text-nomad-lime">{d.room_code}</td>
                            <td className="px-4 py-3">{d.trip_title}</td>
                            <td className="px-4 py-3">{d.company_name}</td>
                            <td className="px-4 py-3">{d.guide_name}</td>
                            <td className="px-4 py-3 capitalize">{d.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
            
          </div>
        )}
      </div>
    </div>
  );
}
