import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  LogIn,
  Moon,
  Sun,
} from "lucide-react-native";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { LiquidButton } from "@/components/LiquidButton";
import { LoginBrandHero } from "@/components/LoginBrandHero";
import { useAuth } from "@/context/AuthContext";

export default function LoginScreen() {
  const {
    palette,
    themeMode,
    setThemeMode,
    signIn,
    sessionNotice,
    clearSessionNotice,
    setLoginTransitioning,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loginSucceeded, setLoginSucceeded] = useState(false);
  const [welcomeName, setWelcomeName] = useState("Bem-vindo");
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cardWidth, setCardWidth] = useState(320);

  const passwordRef = useRef<TextInput>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animações de entrada da tela
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslateY = useRef(new Animated.Value(26)).current;
  const cardScale = useRef(new Animated.Value(1)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;

  // Animação de erro (shake horizontal)
  const shakeX = useRef(new Animated.Value(0)).current;

  // Barra de progresso deslizante durante autenticação
  const progressX = useRef(new Animated.Value(-1)).current;

  // Animação de boas-vindas pós-login
  const successOpacity = useRef(new Animated.Value(0)).current;
  const successCheckScale = useRef(new Animated.Value(0.35)).current;
  const successRippleScale = useRef(new Animated.Value(0.5)).current;
  const successRippleOpacity = useRef(new Animated.Value(0.5)).current;
  const successTextY = useRef(new Animated.Value(14)).current;

  const visibleError = errorMsg || sessionNotice;

  // Entrada coreografada do card e rodapé
  useEffect(() => {
    const enter = Animated.parallel([
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.timing(cardOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(cardTranslateY, {
            toValue: 0,
            damping: 18,
            stiffness: 180,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(280),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);
    enter.start();
    return () => enter.stop();
  }, [cardOpacity, cardTranslateY, footerOpacity]);

  // Loop da barra deslizante enquanto autentica
  useEffect(() => {
    if (!submitting) {
      progressX.setValue(-1);
      return;
    }
    progressX.setValue(-1);
    const loop = Animated.loop(
      Animated.timing(progressX, {
        toValue: 1,
        duration: 950,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [progressX, submitting]);

  // Cleanup do timer e da flag de transição ao desmontar
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      setLoginTransitioning(false);
    };
  }, [setLoginTransitioning]);

  const triggerShake = useCallback(() => {
    shakeX.setValue(0);
    Animated.sequence([
      Animated.timing(shakeX, {
        toValue: -9,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 9,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: -6,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 6,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: -3,
        duration: 45,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 0,
        duration: 45,
        useNativeDriver: true,
      }),
    ]).start();
  }, [shakeX]);

  const playSuccessTransition = useCallback(
    (firstName: string) => {
      setWelcomeName(firstName);
      setLoginSucceeded(true);

      successOpacity.setValue(0);
      successCheckScale.setValue(0.35);
      successRippleScale.setValue(0.5);
      successRippleOpacity.setValue(0.5);
      successTextY.setValue(14);

      Animated.parallel([
        Animated.timing(cardOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(cardScale, {
          toValue: 0.96,
          duration: 180,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(footerOpacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(90),
          Animated.parallel([
            Animated.timing(successOpacity, {
              toValue: 1,
              duration: 240,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(successCheckScale, {
              toValue: 1,
              damping: 12,
              stiffness: 200,
              useNativeDriver: true,
            }),
            Animated.timing(successTextY, {
              toValue: 0,
              duration: 280,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(successRippleScale, {
              toValue: 1.6,
              duration: 620,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(successRippleOpacity, {
              toValue: 0,
              duration: 620,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]).start();

      transitionTimerRef.current = setTimeout(() => {
        Animated.timing(screenOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }).start(() => {
          setLoginTransitioning(false);
        });
      }, 1000);
    },
    [
      cardOpacity,
      cardScale,
      footerOpacity,
      screenOpacity,
      setLoginTransitioning,
      successCheckScale,
      successOpacity,
      successRippleOpacity,
      successRippleScale,
      successTextY,
    ]
  );

  const handleSubmit = async () => {
    if (submitting || loginSucceeded) return;
    setErrorMsg(null);
    clearSessionNotice();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg("Informe seu e-mail e senha para entrar.");
      triggerShake();
      return;
    }

    setSubmitting(true);
    setLoginTransitioning(true);
    try {
      const loggedUser = await signIn(cleanEmail, password, rememberMe);
      const rawName = (loggedUser?.full_name || "").trim();
      const firstName =
        rawName.split(/\s+/)[0] || cleanEmail.split("@")[0] || "Usuário";
      setSubmitting(false);
      playSuccessTransition(firstName);
    } catch (err) {
      setSubmitting(false);
      setLoginTransitioning(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível entrar. Verifique seus dados."
      );
      triggerShake();
    }
  };

  const toggleTheme = () => {
    void setThemeMode(themeMode === "dark" ? "light" : "dark");
  };

  const indicatorWidth = Math.max(96, Math.round(cardWidth * 0.42));
  const indicatorTranslateX = progressX.interpolate({
    inputRange: [-1, 1],
    outputRange: [-indicatorWidth, cardWidth],
  });

  return (
    <LiquidBackground>
      <Animated.View style={[styles.flex, { opacity: screenOpacity }]}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.topRow}>
            <View />
            <TouchableOpacity
              onPress={toggleTheme}
              activeOpacity={0.8}
              disabled={loginSucceeded}
              accessibilityRole="button"
              accessibilityLabel={
                themeMode === "dark"
                  ? "Mudar para tema claro"
                  : "Mudar para tema escuro"
              }
              style={[
                styles.themeBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  opacity: loginSucceeded ? 0 : 1,
                },
              ]}
            >
              {themeMode === "dark" ? (
                <Sun size={18} color={palette.warning} />
              ) : (
                <Moon size={18} color={palette.textMuted} />
              )}
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.logoWrap}>
                <LoginBrandHero
                  authenticating={submitting}
                  succeeded={loginSucceeded}
                />
              </View>

              <View style={styles.stageWrap}>
                {/* Card principal de login */}
                <Animated.View
                  pointerEvents={loginSucceeded ? "none" : "auto"}
                  onLayout={(e) => {
                    const w = e.nativeEvent.layout.width;
                    if (w > 0 && Math.abs(w - cardWidth) > 1) {
                      setCardWidth(w);
                    }
                  }}
                  style={{
                    opacity: cardOpacity,
                    transform: [
                      { translateY: cardTranslateY },
                      { translateX: shakeX },
                      { scale: cardScale },
                    ],
                  }}
                >
                  <GlassSurface
                    radius={18}
                    elevated
                    accentTopColor={submitting ? undefined : palette.brand}
                    contentStyle={styles.cardOverflow}
                  >
                    {submitting ? (
                      <View
                        style={[
                          styles.progressTrack,
                          { backgroundColor: palette.brandSoft },
                        ]}
                      >
                        <Animated.View
                          style={[
                            styles.progressIndicator,
                            {
                              width: indicatorWidth,
                              backgroundColor: palette.brand,
                              transform: [{ translateX: indicatorTranslateX }],
                            },
                          ]}
                        />
                      </View>
                    ) : null}

                    <View style={styles.cardBody}>
                      <View style={styles.headingGroup}>
                        <Text style={[styles.heading, { color: palette.text }]}>
                          Entrar no Quality Max
                        </Text>
                        <Text
                          style={[
                            styles.subtitle,
                            { color: palette.textMuted },
                          ]}
                        >
                          Acompanhe cards, valide bugs do QA e atualize status
                          direto pelo celular.
                        </Text>
                      </View>

                      {visibleError ? (
                        <View
                          accessibilityRole="alert"
                          style={[
                            styles.errorBox,
                            {
                              backgroundColor: palette.dangerSoft,
                              borderColor: palette.danger + "45",
                            },
                          ]}
                        >
                          <AlertCircle size={16} color={palette.dangerText} />
                          <Text
                            style={[
                              styles.errorText,
                              { color: palette.dangerText },
                            ]}
                          >
                            {visibleError}
                          </Text>
                        </View>
                      ) : null}

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.label, { color: palette.text }]}>
                          E-mail corporativo
                        </Text>
                        <TextInput
                          value={email}
                          onChangeText={(t) => {
                            setEmail(t);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          onFocus={() => setFocusedField("email")}
                          onBlur={() => setFocusedField(null)}
                          onSubmitEditing={() => passwordRef.current?.focus()}
                          editable={!submitting && !loginSucceeded}
                          placeholder="nome@empresa.com"
                          placeholderTextColor={palette.textMuted}
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="email"
                          keyboardType="email-address"
                          returnKeyType="next"
                          accessibilityLabel="E-mail corporativo"
                          style={[
                            styles.input,
                            {
                              backgroundColor: palette.surfaceMuted,
                              borderColor:
                                focusedField === "email"
                                  ? palette.brand
                                  : palette.border,
                              color: palette.text,
                            },
                          ]}
                        />
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.label, { color: palette.text }]}>
                          Senha
                        </Text>
                        <View
                          style={[
                            styles.passwordWrap,
                            {
                              backgroundColor: palette.surfaceMuted,
                              borderColor:
                                focusedField === "password"
                                  ? palette.brand
                                  : palette.border,
                            },
                          ]}
                        >
                          <TextInput
                            ref={passwordRef}
                            value={password}
                            onChangeText={(t) => {
                              setPassword(t);
                              if (errorMsg) setErrorMsg(null);
                            }}
                            onFocus={() => setFocusedField("password")}
                            onBlur={() => setFocusedField(null)}
                            onSubmitEditing={() => void handleSubmit()}
                            editable={!submitting && !loginSucceeded}
                            placeholder="Digite sua senha"
                            placeholderTextColor={palette.textMuted}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="password"
                            returnKeyType="done"
                            accessibilityLabel="Senha"
                            style={[
                              styles.passwordInput,
                              { color: palette.text },
                            ]}
                          />
                          <TouchableOpacity
                            onPress={() => setShowPassword((v) => !v)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={
                              showPassword ? "Ocultar senha" : "Mostrar senha"
                            }
                            style={styles.eyeButton}
                          >
                            {showPassword ? (
                              <EyeOff size={19} color={palette.textMuted} />
                            ) : (
                              <Eye size={19} color={palette.textMuted} />
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.switchRow,
                          { borderTopColor: palette.border },
                        ]}
                      >
                        <Text
                          style={[styles.switchLabel, { color: palette.text }]}
                        >
                          Manter sessão neste aparelho
                        </Text>
                        <Switch
                          value={rememberMe}
                          onValueChange={setRememberMe}
                          disabled={submitting || loginSucceeded}
                          trackColor={{
                            false: palette.border,
                            true: palette.brand,
                          }}
                          thumbColor="#ffffff"
                        />
                      </View>

                      <LiquidButton
                        label={submitting ? "Verificando acesso..." : "Entrar"}
                        onPress={() => void handleSubmit()}
                        loading={submitting}
                        icon={<LogIn size={18} color="#ffffff" />}
                      />
                    </View>
                  </GlassSurface>
                </Animated.View>

                {/* Card de boas-vindas pós-autenticação */}
                {loginSucceeded ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.successOverlay,
                      {
                        opacity: successOpacity,
                      },
                    ]}
                  >
                    <GlassSurface
                      radius={18}
                      elevated
                      accentTopColor={palette.success}
                      contentStyle={styles.successCardBody}
                    >
                      <View style={styles.successIconStage}>
                        <Animated.View
                          style={[
                            styles.successRipple,
                            {
                              backgroundColor: palette.successSoft,
                              borderColor: palette.success,
                              opacity: successRippleOpacity,
                              transform: [{ scale: successRippleScale }],
                            },
                          ]}
                        />
                        <Animated.View
                          style={[
                            styles.successCircle,
                            {
                              backgroundColor: palette.success,
                              transform: [{ scale: successCheckScale }],
                            },
                          ]}
                        >
                          <Check size={30} color="#ffffff" strokeWidth={3} />
                        </Animated.View>
                      </View>

                      <Animated.View
                        style={[
                          styles.successTextWrap,
                          { transform: [{ translateY: successTextY }] },
                        ]}
                      >
                        <Text
                          style={[styles.successTitle, { color: palette.text }]}
                        >
                          Bem-vindo, {welcomeName}!
                        </Text>
                        <Text
                          style={[
                            styles.successSubtitle,
                            { color: palette.textMuted },
                          ]}
                        >
                          Sincronizando suas demandas...
                        </Text>
                      </Animated.View>
                    </GlassSurface>
                  </Animated.View>
                ) : null}
              </View>

              <Animated.Text
                style={[
                  styles.footerNote,
                  { color: palette.textMuted, opacity: footerOpacity },
                ]}
              >
                Ambiente integrado ao board e alertas do Quality Max Web
              </Animated.Text>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Animated.View>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  themeBtn: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 20,
  },
  logoWrap: {
    alignItems: "center",
  },
  stageWrap: {
    position: "relative",
    justifyContent: "center",
  },
  cardOverflow: {
    overflow: "hidden",
  },
  progressTrack: {
    height: 3,
    width: "100%",
    overflow: "hidden",
  },
  progressIndicator: {
    height: 3,
    borderRadius: 2,
  },
  cardBody: {
    padding: 20,
    gap: 14,
  },
  headingGroup: {
    gap: 4,
  },
  heading: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1.2,
    paddingHorizontal: 13,
    fontSize: 14.5,
  },
  passwordWrap: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1.2,
    flexDirection: "row",
    alignItems: "center",
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 13,
    fontSize: 14.5,
    minHeight: 44,
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  switchLabel: {
    fontSize: 13.5,
    fontWeight: "500",
  },
  successOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
  },
  successCardBody: {
    paddingVertical: 34,
    paddingHorizontal: 22,
    alignItems: "center",
    gap: 16,
  },
  successIconStage: {
    width: 84,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  successRipple: {
    position: "absolute",
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  successTextWrap: {
    alignItems: "center",
    gap: 5,
  },
  successTitle: {
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  successSubtitle: {
    fontSize: 13.5,
    fontWeight: "500",
    textAlign: "center",
  },
  footerNote: {
    fontSize: 12,
    textAlign: "center",
  },
});
