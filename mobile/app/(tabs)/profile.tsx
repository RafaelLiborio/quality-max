import React from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { getInitials } from "@/utils/text";

export default function ProfileScreen() {
  const {
    user,
    themeMode,
    palette,
    pushStatusLabel,
    setThemeMode,
    refreshPushRegistration,
    signOut,
  } = useAuth();
  const { linkedDeveloperIds } = useData();

  const handleSignOut = () => {
    Alert.alert("Sair da conta", "Deseja desconectar este aparelho?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <BrandHeaderLogo compact />

        {/* Cartao de Perfil */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.userRow}>
            {user?.avatar_url ? (
              <Image source={{ uri: user.avatar_url }} style={styles.avatarImg} />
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
            <View style={styles.userInfo}>
              <Text style={[styles.name, { color: palette.text }]}>
                {user?.full_name || "Usuário"}
              </Text>
              <Text style={[styles.email, { color: palette.textMuted }]}>
                {user?.email}
              </Text>
              <View
                style={[styles.rolePill, { backgroundColor: palette.brandSoft }]}
              >
                <Text style={[styles.roleText, { color: palette.brand }]}>
                  {user?.job_title || "Dev"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Preferencias */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Preferências do App
          </Text>

          <View style={styles.settingRow}>
            <View style={styles.settingLabelWrap}>
              <Ionicons
                name={themeMode === "dark" ? "moon" : "sunny-outline"}
                size={18}
                color={palette.brand}
              />
              <Text style={[styles.settingLabel, { color: palette.text }]}>
                Tema Escuro
              </Text>
            </View>
            <Switch
              value={themeMode === "dark"}
              onValueChange={(val) =>
                void setThemeMode(val ? "dark" : "light")
              }
              trackColor={{ false: palette.border, true: palette.brand }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          <View style={styles.settingRow}>
            <View style={styles.settingLabelWrap}>
              <Ionicons
                name="notifications-outline"
                size={18}
                color={palette.brand}
              />
              <View style={{ flex: 1 }}>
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
            <TouchableOpacity onPress={refreshPushRegistration}>
              <Text style={[styles.actionLink, { color: palette.brand }]}>
                Atualizar
              </Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          <View style={styles.settingRow}>
            <View style={styles.settingLabelWrap}>
              <Ionicons name="link-outline" size={18} color={palette.brand} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Vínculo Dev ↔ Usuário
                </Text>
                <Text
                  style={[styles.settingSub, { color: palette.textMuted }]}
                >
                  {linkedDeveloperIds.length > 0
                    ? `${linkedDeveloperIds.length} cadastro(s) vinculado(s)`
                    : "Nenhum cadastro vinculado (mostrando todo o board)"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Botao Sair */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSignOut}
          style={[
            styles.logoutBtn,
            {
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger + "55",
            },
          ]}
        >
          <Ionicons
            name="log-out-outline"
            size={18}
            color={palette.dangerText}
          />
          <Text style={[styles.logoutText, { color: palette.dangerText }]}>
            Sair da conta
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 16,
    gap: 16,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarImg: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
  },
  userInfo: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: 17,
    fontWeight: "800",
  },
  email: {
    fontSize: 13,
  },
  rolePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 2,
  },
  roleText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  settingLabelWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  settingSub: {
    fontSize: 12,
    marginTop: 2,
  },
  actionLink: {
    fontSize: 13,
    fontWeight: "700",
  },
  divider: {
    height: 1,
  },
  logoutBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
});
