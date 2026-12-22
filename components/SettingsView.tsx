import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { APP_ICONS } from '../constants/brand';
import { THEME_IDS, THEME_LABELS, ThemeId } from '../constants/themes';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { chooseHabitExportFile, exportHabitsFile, HabitBackupFile, parseHabitExport } from '../utils/habitTransfer';
import {
  browserDeviceName,
  formatLastActive,
  getDeviceSessionInfo,
  getDeviceToken,
  logoutThisDevice,
  touchLinkedDevice,
  type LinkedDevice,
} from '../utils/devicePair';
import { IconTile, SettingsGroup, SettingsHeader, SettingsRow } from './SettingsChrome';

interface SettingsViewProps {
  habits: Habit[];
  templates: { id: string; name: string }[];
  activeTemplateId: string;
  onBack: () => void;
  onSwitchTemplate: (id: string) => void;
  onRenameTemplate: (id: string, name: string) => void;
  onDeleteTemplate: (id: string) => void;
  onCreateTemplate: (name: string) => void;
  onImportHabits: (
    habits: Habit[],
    name: string,
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => void | Promise<void>;
  onMergeHabits: (
    choices: { habit: Habit; action: 'replace' | 'skip' }[],
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => void | Promise<void>;
  isPro: boolean;
  onRequirePro: () => void;
  onLinkDevice?: () => void;
  onDeviceLogout?: () => void;
}

type SettingsSection = 'appearance' | 'templates' | 'devices' | 'data';

const PRO_THEMES = new Set<ThemeId>(['ember', 'alpha']);

function isProTheme(id: ThemeId) {
  return PRO_THEMES.has(id);
}

export function SettingsView({
  habits,
  templates,
  activeTemplateId,
  onBack,
  onSwitchTemplate,
  onRenameTemplate,
  onDeleteTemplate,
  onCreateTemplate,
  onImportHabits,
  onMergeHabits,
  isPro,
  onRequirePro,
  onLinkDevice,
  onDeviceLogout,
}: SettingsViewProps) {
  const { theme, themeId, setThemeId } = useAppTheme();
  const { desktop, dialogWidth } = useDeviceLayout();
  const activeTemplate = templates.find(template => template.id === activeTemplateId);
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [importDraft, setImportDraft] = useState<Habit[] | null>(null);
  const [importName, setImportName] = useState('');
  const [importChoices, setImportChoices] = useState<Record<number, 'replace' | 'skip'>>({});
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('Reading your file…');
  const [importHabitName, setImportHabitName] = useState('');
  const [importNotice, setImportNotice] = useState<{ title: string; message: string } | null>(null);
  const [importFiles, setImportFiles] = useState<HabitBackupFile[] | null>(null);
  const [linkedSession, setLinkedSession] = useState<LinkedDevice | null>(null);
  const [sessionLinked, setSessionLinked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  useEffect(() => {
    let cancelled = false;
    getDeviceToken()
      .then(async (token) => {
        if (cancelled) return;
        if (!token) {
          setSessionLinked(false);
          setLinkedSession(null);
          return;
        }
        setSessionLinked(true);
        try {
          const info = (await touchLinkedDevice(token)) ?? (await getDeviceSessionInfo(token));
          if (!cancelled) setLinkedSession(info);
        } catch {
          if (!cancelled) {
            setLinkedSession({
              id: 'this-computer',
              deviceName: browserDeviceName(),
              lastSeen: null,
              createdAt: null,
            });
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const confirmLogoutThisComputer = () => {
    const run = async () => {
      setLoggingOut(true);
      try {
        await logoutThisDevice();
        setSessionLinked(false);
        setLinkedSession(null);
        onDeviceLogout?.();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not log out this computer.';
        if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(message);
        else Alert.alert('Could not log out', message);
      } finally {
        setLoggingOut(false);
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Log out this computer? Habidisc will keep working locally until you link a phone again.')) {
        run().catch(() => {});
      }
      return;
    }
    Alert.alert('Log out this computer', 'Habidisc will keep working locally until you link a phone again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => { run().catch(() => {}); } },
    ]);
  };

  const handleExport = async () => {
    if (habits.length === 0) {
      Alert.alert('No habits', 'Add a habit before exporting.');
      return;
    }
    try {
      const name = await exportHabitsFile(habits, activeTemplate?.name);
      Alert.alert('Saved', `${name} was saved to the folder you picked.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save habits.';
      if (/cancel/i.test(message)) return;
      Alert.alert('Export failed', message);
    }
  };

  const showImportError = (error: unknown) => {
    const message = error instanceof Error ? error.message : 'Could not import habits.';
    if (/cancel/i.test(message)) return;
    setImportNotice({ title: 'Import failed', message });
  };

  const reportAdded = (done: number, _total: number, habitName: string) => {
    setImportStatus(`${done} added…`);
    setImportHabitName(habitName);
  };

  const finishImport = async (
    run: (onProgress: (done: number, total: number, habitName: string) => void) => Promise<void>,
    notice: { title: string; message: string }
  ) => {
    setImportStatus('1 added…');
    setImportHabitName('');
    setImporting(true);
    setImportNotice(null);
    await new Promise(resolve => setTimeout(resolve, 40));
    try {
      await run(reportAdded);
      setImportNotice(notice);
    } catch (error) {
      showImportError(error);
    } finally {
      setImporting(false);
    }
  };

  const importBackup = async (file: HabitBackupFile) => {
    setImportFiles(null);
    setImportStatus('Reading your file…');
    setImportHabitName('');
    setImporting(true);
    setImportNotice(null);
    await new Promise(resolve => setTimeout(resolve, 40));
    try {
      const imported = parseHabitExport(await file.read());
      if (habits.length === 0) {
        setImportStatus('1 added…');
        setImportHabitName('');
        await new Promise(resolve => setTimeout(resolve, 40));
        await onImportHabits(imported, activeTemplate?.name || 'My habits', reportAdded);
        const count = imported.length;
        setImportNotice({
          title: 'Imported',
          message: `${count} habit${count === 1 ? '' : 's'} loaded.`,
        });
        return;
      }
      const stamp = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      setImportName(`Imported ${stamp}`);
      setImportChoices(Object.fromEntries(imported.map((_, index) => [index, 'replace'])));
      setImportDraft(imported);
    } catch (error) {
      showImportError(error);
    } finally {
      setImporting(false);
    }
  };

  const handleImport = async () => {
    try {
      const chosen = await chooseHabitExportFile();
      if (Array.isArray(chosen)) {
        setImportFiles(chosen);
        return;
      }
      await importBackup(chosen);
    } catch (error) {
      showImportError(error);
    }
  };

  const appearance = (
    <SettingsGroup title="Theme">
      {THEME_IDS.map((id, index) => {
        const active = themeId === id;
        const label = THEME_LABELS[id];
        const locked = !isPro && isProTheme(id);
        return (
          <SettingsRow
            key={id}
            last={index === THEME_IDS.length - 1}
            onPress={() => {
              if (locked) {
                onRequirePro();
                return;
              }
              setThemeId(id);
            }}
            leading={
              <Image
                source={APP_ICONS[id]}
                style={{ width: 20, height: 20, borderRadius: 4 }}
                resizeMode="contain"
              />
            }
            label={label}
            trailing={
              locked ? (
                <Ionicons name="lock-closed" size={14} color={theme.colors.textMuted} />
              ) : active ? (
                <Ionicons name="checkmark" size={16} color={theme.colors.text} />
              ) : null
            }
          />
        );
      })}
    </SettingsGroup>
  );

  const templatesGroup = (
    <SettingsGroup
      title="Templates"
      action={
        <TouchableOpacity
          onPress={() => onCreateTemplate(`Template ${templates.length + 1}`)}
          accessibilityLabel="New template"
          activeOpacity={0.7}
        >
          <Text style={{ color: theme.colors.textMuted, fontSize: 13, fontWeight: '500' }}>New</Text>
        </TouchableOpacity>
      }
    >
      {templates.map((template, index) => {
        const active = template.id === activeTemplateId;
        const editing = editingId === template.id;
        const last = index === templates.length - 1;
        return (
          <View key={template.id} style={styles.templateRow}>
            {editing ? (
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                autoFocus
                placeholder="Template name"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.pillInput, { color: theme.colors.text }]}
                onSubmitEditing={() => {
                  onRenameTemplate(template.id, nameDraft);
                  setEditingId(null);
                }}
              />
            ) : (
              <TouchableOpacity
                style={styles.pillName}
                onPress={() => onSwitchTemplate(template.id)}
                activeOpacity={0.7}
              >
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, color: theme.colors.text, fontWeight: '500', fontSize: 14 }}
                >
                  {template.name}
                </Text>
                {active ? (
                  <Ionicons name="checkmark" size={16} color={theme.colors.text} />
                ) : null}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.pillAction}
              onPress={() => {
                if (editing) {
                  onRenameTemplate(template.id, nameDraft);
                  setEditingId(null);
                  return;
                }
                setNameDraft(template.name);
                setEditingId(template.id);
              }}
              accessibilityLabel={editing ? 'Save template name' : 'Edit template'}
            >
              <Ionicons name={editing ? 'checkmark' : 'pencil-outline'} size={16} color={theme.colors.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pillAction}
              onPress={() => {
                if (templates.length <= 1) {
                  Alert.alert('Keep one template', 'Add another template before deleting this one.');
                  return;
                }
                const remove = () => {
                  if (editingId === template.id) setEditingId(null);
                  onDeleteTemplate(template.id);
                };
                if (Platform.OS === 'web') {
                  if (typeof window !== 'undefined' && window.confirm(`Delete ${template.name}? Its habits will be removed.`)) {
                    remove();
                  }
                  return;
                }
                Alert.alert('Delete template', `Delete ${template.name}? Its habits will be removed.`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: remove },
                ]);
              }}
              accessibilityLabel="Delete template"
            >
              <Ionicons name="trash-outline" size={16} color={theme.colors.textMuted} />
            </TouchableOpacity>
            {!last ? (
              <View pointerEvents="none" style={[styles.templateSeparator, { backgroundColor: theme.colors.border }]} />
            ) : null}
          </View>
        );
      })}
    </SettingsGroup>
  );

  const devices = onLinkDevice || sessionLinked ? (
    <>
      {sessionLinked ? (
        <SettingsGroup title="This computer" footer="Logging out clears this browser’s link. Your habits stay on this computer.">
          <SettingsRow
            leading={<IconTile name="laptop-outline" color={theme.colors.textMuted} />}
            label={linkedSession?.deviceName || browserDeviceName()}
            detail={linkedSession?.lastSeen ? `Last active ${formatLastActive(linkedSession.lastSeen)}` : 'Linked on this browser'}
          />
          <SettingsRow
            last
            onPress={loggingOut ? undefined : confirmLogoutThisComputer}
            leading={<IconTile name="log-out-outline" color={theme.colors.textMuted} />}
            label={loggingOut ? 'Logging out…' : 'Log out'}
            disabled={loggingOut}
          />
        </SettingsGroup>
      ) : null}
      {onLinkDevice ? (
        <SettingsGroup title="Devices">
          <SettingsRow
            last
            onPress={onLinkDevice}
            leading={<IconTile name="qr-code-outline" color={theme.colors.textMuted} />}
            label="Link phone"
            trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />}
          />
        </SettingsGroup>
      ) : null}
    </>
  ) : null;

  const data = (
    <SettingsGroup title="Data">
      <SettingsRow
        onPress={handleExport}
        leading={<IconTile name="share-outline" color={theme.colors.textMuted} />}
        label="Export habits"
        trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />}
      />
      <SettingsRow
        last={!importDraft}
        onPress={handleImport}
        leading={<IconTile name="download-outline" color={theme.colors.textMuted} />}
        label="Import habits"
        trailing={<Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />}
      />

      {importDraft && (
        <View style={styles.importDraft}>
          <Text style={[styles.hint, { color: theme.colors.textMuted, marginTop: 0 }]}>
            Name this template before adding {importDraft.length} habit{importDraft.length === 1 ? '' : 's'}.
          </Text>
          <TextInput
            value={importName}
            onChangeText={setImportName}
            placeholder="Template name"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.nameInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}
          />
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }]}
              onPress={() => setImportDraft(null)}
            >
              <Text style={[styles.buttonText, { color: theme.colors.text }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.primary }]}
              onPress={() => {
                const count = importDraft.length;
                const draft = importDraft;
                const name = importName;
                setImportDraft(null);
                finishImport(
                  (onProgress) => Promise.resolve(onImportHabits(draft, name, onProgress)),
                  { title: 'Imported', message: `${count} habit${count === 1 ? '' : 's'} loaded.` }
                );
              }}
            >
              <Text style={styles.buttonText}>New template</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
            Or keep {activeTemplate?.name || 'this template'} and choose each habit.
          </Text>
          {importDraft.map((habit, index) => {
            const match = habits.find(item =>
              item.id === habit.id || item.name.trim().toLowerCase() === habit.name.trim().toLowerCase()
            );
            const choice = importChoices[index] ?? 'replace';
            return (
              <View key={`${habit.id}-${index}`} style={styles.importHabit}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: '500' }} numberOfLines={1}>{habit.name}</Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }} numberOfLines={1}>
                    {match ? `Matches ${match.name}` : 'New habit'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setImportChoices(prev => ({ ...prev, [index]: 'replace' }))}
                  style={[styles.choice, { borderColor: theme.colors.primary, backgroundColor: choice === 'replace' ? theme.colors.primary : 'transparent' }]}
                >
                  <Text style={{ color: choice === 'replace' ? '#ffffff' : theme.colors.primary, fontWeight: '600', fontSize: 12 }}>
                    {match ? 'Replace' : 'Add'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setImportChoices(prev => ({ ...prev, [index]: 'skip' }))}
                  style={[styles.choice, { borderColor: theme.colors.border, backgroundColor: choice === 'skip' ? theme.colors.text : 'transparent' }]}
                >
                  <Text style={{ color: choice === 'skip' ? theme.colors.surface : theme.colors.text, fontWeight: '600', fontSize: 12 }}>
                    Skip
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.primarySoft, borderWidth: 1, borderColor: theme.colors.primary, marginTop: 8 }]}
            onPress={() => {
              const count = importDraft.filter((_, index) => (importChoices[index] ?? 'replace') !== 'skip').length;
              const choices = importDraft.map((habit, index) => ({
                habit,
                action: importChoices[index] ?? 'replace' as const,
              }));
              setImportDraft(null);
              finishImport(
                (onProgress) => Promise.resolve(onMergeHabits(choices, onProgress)),
                { title: 'Updated', message: `${count} habit${count === 1 ? '' : 's'} loaded.` }
              );
            }}
          >
            <Text style={[styles.buttonText, { color: theme.colors.primary }]}>Update this template</Text>
          </TouchableOpacity>
        </View>
      )}
    </SettingsGroup>
  );

  const navItems: { id: SettingsSection; label: string }[] = [
    { id: 'appearance', label: 'Appearance' },
    { id: 'templates', label: 'Templates' },
    ...(onLinkDevice || sessionLinked ? [{ id: 'devices' as const, label: 'Devices' }] : []),
    { id: 'data', label: 'Data' },
  ];

  const sectionTitle = navItems.find(item => item.id === section)?.label ?? 'Settings';
  const sectionBody = section === 'appearance'
    ? appearance
    : section === 'templates'
      ? templatesGroup
      : section === 'devices'
        ? devices
        : data;

  const importModal = (
    <Modal visible={importing || !!importNotice || !!importFiles} transparent animationType="fade" onRequestClose={() => { if (importing) return; setImportNotice(null); setImportFiles(null); }}>
      <View style={styles.overlay}>
        <View style={[styles.popup, { width: dialogWidth, backgroundColor: theme.colors.dialogBg, borderColor: theme.colors.dialogBorder }]}>
          {importFiles ? (
            <>
              <Text style={[styles.popupTitle, { color: theme.colors.dialogInk, marginTop: 0 }]}>Choose a file</Text>
              <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]}>
                Pick the habit backup in this folder.
              </Text>
              <ScrollView style={styles.fileList} showsVerticalScrollIndicator={false}>
                {importFiles.map((file, index) => (
                  <TouchableOpacity
                    key={`${file.name}-${index}`}
                    style={[styles.fileRow, { borderColor: theme.colors.dialogBorder, backgroundColor: theme.colors.dialogFill }]}
                    onPress={() => { importBackup(file); }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="document-text-outline" size={18} color={theme.colors.primary} />
                    <Text style={[styles.fileName, { color: theme.colors.dialogInk }]} numberOfLines={1}>{file.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={[styles.popupButton, { backgroundColor: theme.colors.primarySoft, borderWidth: 1, borderColor: theme.colors.primary }]}
                onPress={() => setImportFiles(null)}
                activeOpacity={0.8}
              >
                <Text style={[styles.buttonText, { color: theme.colors.primary }]}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : importing ? (
            <>
              <ActivityIndicator size="large" color={theme.colors.primary} />
              <Text style={[styles.popupTitle, { color: theme.colors.dialogInk }]}>Importing habits</Text>
              <Text style={[styles.popupCount, { color: theme.colors.dialogInk }]}>
                {importStatus}
              </Text>
              {importHabitName ? (
                <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]} numberOfLines={1}>
                  {importHabitName}
                </Text>
              ) : null}
            </>
          ) : importNotice ? (
            <>
              <View style={[styles.popupMark, { backgroundColor: theme.colors.primarySoft }]}>
                <Ionicons
                  name={importNotice.title === 'Import failed' ? 'alert-circle-outline' : 'checkmark'}
                  size={28}
                  color={importNotice.title === 'Import failed' ? (theme.colors.trendDown ?? theme.colors.primary) : theme.colors.primary}
                />
              </View>
              <Text style={[styles.popupTitle, { color: theme.colors.dialogInk }]}>{importNotice.title}</Text>
              <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]}>{importNotice.message}</Text>
              <TouchableOpacity
                style={[styles.popupButton, { backgroundColor: theme.colors.primary }]}
                onPress={() => setImportNotice(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.buttonText}>OK</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );

  if (desktop) {
    return (
      <View style={[styles.screen, styles.desktop, { backgroundColor: theme.colors.bg }]}>
        <View style={[styles.side, { borderRightColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <View style={styles.sideHead}>
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={styles.sideBack}>
              <Ionicons name="chevron-back" size={18} color={theme.colors.text} />
            </Pressable>
            <Text style={[styles.sideTitle, { color: theme.colors.text }]}>Settings</Text>
          </View>
          {navItems.map((item) => {
            const active = section === item.id;
            const lit = active || hoveredNav === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setSection(item.id)}
                onHoverIn={() => setHoveredNav(item.id)}
                onHoverOut={() => setHoveredNav(null)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
                style={[styles.sideRow, { backgroundColor: lit ? theme.colors.surfaceAlt : 'transparent' }]}
              >
                <Text style={[styles.sideLabel, { color: active ? theme.colors.text : theme.colors.textMuted, fontWeight: active ? '600' : '500' }]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView contentContainerStyle={styles.desktopContent} showsVerticalScrollIndicator={false}>
          <Text style={[styles.pageTitle, { color: theme.colors.text }]}>{sectionTitle}</Text>
          {sectionBody}
        </ScrollView>
        {importModal}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
      <SettingsHeader title="Settings" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {appearance}
        {templatesGroup}
        {devices}
        {data}
      </ScrollView>
      {importModal}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  desktop: {
    flexDirection: 'row',
  },
  side: {
    width: 220,
    borderRightWidth: 1,
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 10,
  },
  sideHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    marginBottom: 12,
    minHeight: 32,
  },
  sideBack: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  sideRow: {
    minHeight: 32,
    borderRadius: 6,
    paddingHorizontal: 8,
    justifyContent: 'center',
    marginBottom: 2,
  },
  sideLabel: {
    fontSize: 14,
  },
  desktopContent: {
    paddingHorizontal: 40,
    paddingTop: 36,
    paddingBottom: 40,
    maxWidth: 720,
    width: '100%',
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 24,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  nameInput: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 10,
  },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
  },
  templateSeparator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  pillName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    paddingVertical: 8,
  },
  pillInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 8,
  },
  pillAction: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importDraft: {
    paddingTop: 12,
    paddingBottom: 8,
  },
  importHabit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    flex: 1,
    minHeight: 36,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popup: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  popupMark: {
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  popupTitle: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 14,
  },
  popupCount: {
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },
  popupMessage: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  popupButton: {
    alignSelf: 'stretch',
    minHeight: 40,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  fileList: {
    alignSelf: 'stretch',
    maxHeight: 280,
    marginTop: 14,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  fileName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
});
