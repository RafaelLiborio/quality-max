import React, { useMemo, useState } from "react";
import Constants from "expo-constants";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bell,
  Check,
  Link2,
  LogOut,
  Moon,
  Palette,
  Pencil,
  RefreshCw,
  Send,
  Shield,
  Sun,
  X,
} from "lucide-react-native";
import { sendTestPushApi } from "@/api/client";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { LiquidButton } from "@/components/LiquidButton";
import { API_BASE_URL } from "@/config";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useToast } from "@/context/ToastContext";
import { ACCENT_PRESETS } from "@/theme";
import {
  formatSyncTimestamp,
  getInitials,
  isApprovedColumnTitle,
  isCardLinkedToUser,
  isQaColumnTitle,
  isRejectedColumnTitle,
} from "@/utils/text";

export default function ProfileScreen() {
  const {
    token,
    user,
    themeMode,
    accentColor,
    palette,
    pushStatusLabel,
    setThemeMode,
    setAccentColor,
    updateProfile,
    refreshPushRegistration,
    signOut,
  } = useAuth();
  const {
    columns,
    cards,
    linkedDeveloperIds,
    lastSyncedAt,
    refreshing,
    refreshAll,
  } = useData();
  const { showToast } = useToast();

  const [testingPush, setTestingPush] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editJobTitle, setEditJobTitle] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const summaryStats = useMemo(() => {
    const colMap = new Map(columns.map((c) => [c.id, c]));
    let linked = 0;
    let inDev = 0;
    let inQa = 0;
    let bugs = 0;

    for (const c of cards) {
      const col = colMap.get(c.column_id);
      if (isApprovedColumnTitle(col?.title) || col?.is_done) continue;
      if (
        !isCardLinkedToUser({
          card: c,
          user,
          linkedDeveloperIds,
          columnTitle: col?.title,
        })
      ) {
        continue;
      }
      linked += 1;
      if (c.work_item_type === "bug" || isRejectedColumnTitle(col?.title)) {
        bugs += 1;
      } else if (isQaColumnTitle(col?.title)) {
        inQa += 1;
      } else {
        inDev += 1;
      }
    }
    return { linked, inDev, inQa, bugs };
  }, [columns, cards, user, linkedDeveloperIds]);

  const openEditModal = () => {
    setEditName(user?.full_name || "");
    setEditJobTitle(user?.job_title || "");
    setEditOpen(true);
  };

  const handleSaveProfile = async () => {
    const cleanName = editName.trim();
    if (cleanName.length < 2) {
      showToast("Informe um nome válido.", "warning");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: cleanName,
        job_title: editJobTitle.trim() || "Analista de QA",
      });
      setEditOpen(false);
      showToast("Perfil atualizado com sucesso!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Erro ao salvar perfil.",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTestPush = async () => {
    if (!token) return;
    setTestingPush(true);
    try {
      await refreshPushRegistration();
      const res = await sendTestPushApi(token);
      if (res.sent > 0) {
        showToast(
          `Push enviado para ${res.sent} dispositivo(s).`,
          "success"
        );
      } else if (!res.fcm_configured) {
        Alert.alert(
          "Firebase ainda pendente no servidor",
          "O servidor recebeu o pedido, mas a chave do Firebase (FCM) ainda precisa ser vinculada na Vercel."
        );
      } else if (res.tokens_count === 0) {
        Alert.alert(
          "Token do aparelho indisponível",
          `${pushStatusLabel}. Confira se o app possui permissão de notificações.`
        );
      } else {
        showToast(
          "Token registrado, mas o serviço Push não confirmou entrega.",
          "warning"
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Erro ao testar Push.",
        "error"
      );
    } finally {
      setTestingPush(false);
    }
  };

  const handleManualSync = async () => {
    await refreshAll(false);
    showToast("Dados sincronizados com o Quality Max.", "success");
  };

  const handleSignOut = () => {
    Alert.alert("Sair da conta", "Deseja desconectar este aparelho?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topHeader}>
            <BrandHeaderLogo compact />
          </View>

          {/* Hero Profile Card */}
          <GlassSurface
            radius={16}
            accentTopColor={palette.brand}
            contentStyle={styles.cardBody}
          >
            <View style={styles.userRow}>
              <View
                style={[styles.avatarRing, { borderColor: palette.brand }]}
              >
                {user?.avatar_url ? (
                  <Image
                    source={{ uri: user.avatar_url }}
                    style={styles.avatarImg}
                  />
                ) : (
                  <View
                    style={[
                      styles.avatarFallback,
                      { backgroundColor: palette.brand },
                    ]}
                  >
                    <Text style={styles.avatarText}>
                      {getInitials(user?.full_name)}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.userInfo}>
                <Text
                  numberOfLines={1}
                  style={[styles.name, { color: palette.text }]}
                >
                  {user?.full_name || "Usuário"}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.email, { color: palette.textMuted }]}
                >
                  {user?.email}
                </Text>
                <View style={styles.roleBadges}>
                  <View
                    style={[
                      styles.rolePill,
                      { backgroundColor: palette.brandSoft },
                    ]}
                  >
                    <Text style={[styles.roleText, { color: palette.brand }]}>
                      {user?.job_title || "Dev"}
                    </Text>
                  </View>
                  {user?.is_admin ? (
                    <View
                      style={[
                        styles.rolePill,
                        { backgroundColor: palette.warningSoft },
                      ]}
                    >
                      <Shield size={10} color={palette.warningText} />
                      <Text
                        style={[
                          styles.roleText,
                          { color: palette.warningText },
                        ]}
                      >
                        Admin
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <TouchableOpacity
                onPress={openEditModal}
                accessibilityRole="button"
                accessibilityLabel="Editar perfil"
                style={[
                  styles.editBtn,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Pencil size={15} color={palette.text} />
              </TouchableOpacity>
            </View>
          </GlassSurface>

          {/* My Summary */}
          <GlassSurface radius={16} contentStyle={styles.cardBody}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Meu Resumo Ativo
            </Text>
            <View style={styles.statsGrid}>
              {[
                { label: "Vinculados", value: summaryStats.linked, color: palette.brand },
                { label: "Em Dev", value: summaryStats.inDev, color: palette.warningText },
                { label: "Em QA", value: summaryStats.inQa, color: palette.skyText },
                { label: "Bugs/Reprov.", value: summaryStats.bugs, color: palette.dangerText },
              ].map((s) => (
                <View
                  key={s.label}
                  style={[
                    styles.statBox,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.statValue, { color: s.color }]}>
                    {s.value}
                  </Text>
                  <Text
                    style={[styles.statLabel, { color: palette.textMuted }]}
                  >
                    {s.label}
                  </Text>
                </View>
              ))}
            </View>
          </GlassSurface>

          {/* Appearance (Web Parity: Light/Dark + 4 Accent Colors) */}
          <GlassSurface radius={16} contentStyle={styles.cardBody}>
            <View style={styles.sectionTitleRow}>
              <Palette size={16} color={palette.brand} />
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Aparência
              </Text>
            </View>

            <View style={styles.prefBlock}>
              <Text style={[styles.prefLabel, { color: palette.textMuted }]}>
                TEMA
              </Text>
              <View
                style={[
                  styles.segmented,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => void setThemeMode("light")}
                  style={[
                    styles.segBtn,
                    themeMode === "light" && {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Sun
                    size={15}
                    color={
                      themeMode === "light"
                        ? palette.brand
                        : palette.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.segText,
                      {
                        color:
                          themeMode === "light"
                            ? palette.brand
                            : palette.textMuted,
                      },
                    ]}
                  >
                    Claro
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => void setThemeMode("dark")}
                  style={[
                    styles.segBtn,
                    themeMode === "dark" && {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Moon
                    size={15}
                    color={
                      themeMode === "dark"
                        ? palette.brand
                        : palette.textMuted
                    }
                  />
                  <Text
                    style={[
                      styles.segText,
                      {
                        color:
                          themeMode === "dark"
                            ? palette.brand
                            : palette.textMuted,
                      },
                    ]}
                  >
                    Escuro
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.prefBlock}>
              <Text style={[styles.prefLabel, { color: palette.textMuted }]}>
                COR DO SISTEMA
              </Text>
              <View style={styles.accentGrid}>
                {ACCENT_PRESETS.map((preset) => {
                  const selected = accentColor === preset.id;
                  return (
                    <TouchableOpacity
                      key={preset.id}
                      activeOpacity={0.82}
                      onPress={() => {
                        void setAccentColor(preset.id);
                        showToast(`Cor alterada para ${preset.label}.`, "info");
                      }}
                      style={[
                        styles.accentOption,
                        {
                          backgroundColor: selected
                            ? palette.brandSoft
                            : palette.surfaceMuted,
                          borderColor: selected
                            ? palette.brand
                            : palette.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.accentSwatch,
                          { backgroundColor: preset.swatch },
                        ]}
                      >
                        {selected ? <Check size={12} color="#ffffff" /> : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.accentLabel,
                          {
                            color: selected ? palette.brand : palette.text,
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </GlassSurface>

          {/* Notifications & Sync */}
          <GlassSurface radius={16} contentStyle={styles.cardBody}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Notificações e Sincronização
            </Text>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                <Bell size={17} color={palette.brand} />
                <View style={styles.flex}>
                  <Text style={[styles.settingLabel, { color: palette.text }]}>
                    Push Notifications
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: palette.textMuted }]}
                  >
                    {pushStatusLabel}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  void refreshPushRegistration();
                  showToast("Status de Push verificado.", "info");
                }}
              >
                <Text style={[styles.actionLink, { color: palette.brand }]}>
                  Atualizar
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              disabled={testingPush}
              onPress={() => void handleTestPush()}
              style={[
                styles.softBtn,
                {
                  backgroundColor: palette.brandSoft,
                  borderColor: palette.brand + "40",
                  opacity: testingPush ? 0.6 : 1,
                },
              ]}
            >
              {testingPush ? (
                <ActivityIndicator size="small" color={palette.brand} />
              ) : (
                <>
                  <Send size={15} color={palette.brand} />
                  <Text style={[styles.softBtnText, { color: palette.brand }]}>
                    Enviar Push de Teste
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View
              style={[styles.divider, { backgroundColor: palette.border }]}
            />

            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                <Link2 size={17} color={palette.brand} />
                <View style={styles.flex}>
                  <Text style={[styles.settingLabel, { color: palette.text }]}>
                    Vínculo Dev ↔ Usuário
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: palette.textMuted }]}
                  >
                    {linkedDeveloperIds.length > 0
                      ? `${linkedDeveloperIds.length} cadastro(s) vinculado(s)`
                      : "Sem vínculo direto (exibindo visão geral)"}
                  </Text>
                </View>
              </View>
            </View>

            <View
              style={[styles.divider, { backgroundColor: palette.border }]}
            />

            <LiquidButton
              label={`Sincronizar agora • ${formatSyncTimestamp(lastSyncedAt)}`}
              variant="secondary"
              size="sm"
              loading={refreshing}
              onPress={() => void handleManualSync()}
              icon={<RefreshCw size={15} color={palette.text} />}
            />

            <Text style={[styles.metaFooter, { color: palette.textMuted }]}>
              Quality Max Mobile v{appVersion} • {API_BASE_URL}
            </Text>
          </GlassSurface>

          <LiquidButton
            label="Sair da conta"
            variant="danger"
            onPress={handleSignOut}
            icon={<LogOut size={17} color={palette.dangerText} />}
          />
        </ScrollView>

        {/* Edit Profile Modal */}
        <Modal
          visible={editOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setEditOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setEditOpen(false)}
            />
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: palette.text }]}>
                  Editar Perfil
                </Text>
                <TouchableOpacity onPress={() => setEditOpen(false)} hitSlop={8}>
                  <X size={20} color={palette.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: palette.text }]}>
                  Nome completo
                </Text>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Seu nome"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.fieldInput,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: palette.text }]}>
                  Cargo / Função
                </Text>
                <TextInput
                  value={editJobTitle}
                  onChangeText={setEditJobTitle}
                  placeholder="Ex.: Analista de QA, Desenvolvedor"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.fieldInput,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.modalActions}>
                <LiquidButton
                  label="Cancelar"
                  variant="secondary"
                  size="sm"
                  onPress={() => setEditOpen(false)}
                  style={styles.flex}
                />
                <LiquidButton
                  label="Salvar"
                  size="sm"
                  loading={savingProfile}
                  onPress={() => void handleSaveProfile()}
                  style={styles.flex}
                />
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 13,
  },
  cardBody: {
    padding: 15,
    gap: 13,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
  },
  userInfo: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  name: {
    fontSize: 16.5,
    fontWeight: "800",
  },
  email: {
    fontSize: 12.5,
  },
  roleBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 2,
  },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "700",
  },
  editBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  statBox: {
    flexBasis: "47%",
    flexGrow: 1,
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    fontSize: 21,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  prefBlock: {
    gap: 7,
  },
  prefLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  segmented: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 7,
  },
  segText: {
    fontSize: 13,
    fontWeight: "700",
  },
  accentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  accentOption: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  accentSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  accentLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    flexShrink: 1,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  settingLabelWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingLabel: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  settingSub: {
    fontSize: 12,
    marginTop: 1,
  },
  actionLink: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  softBtn: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  softBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  metaFooter: {
    fontSize: 11,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 13,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  fieldInput: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
});
