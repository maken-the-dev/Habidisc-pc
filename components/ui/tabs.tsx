import React, { createContext, useContext } from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

interface TabsContextValue {
  value: string;
  onValueChange: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | undefined>(undefined);

interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
  style?: ViewStyle;
}

interface TabsListProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

interface TabsTriggerProps {
  value: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

interface TabsContentProps {
  value: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

function Tabs({ value, onValueChange, children, style, ...props }: TabsProps) {
  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <View style={[styles.tabs, style]} {...props}>
        {children}
      </View>
    </TabsContext.Provider>
  );
}

function TabsList({ children, style, ...props }: TabsListProps) {
  return (
    <View style={[styles.tabsList, style]} {...props}>
      {children}
    </View>
  );
}

function TabsTrigger({ value, children, style, ...props }: TabsTriggerProps) {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error('TabsTrigger must be used within Tabs');
  }

  const { value: currentValue, onValueChange } = context;
  const isActive = currentValue === value;

  return (
    <TouchableOpacity
      style={[
        styles.tabsTrigger,
        isActive && styles.tabsTriggerActive,
        style
      ]}
      onPress={() => onValueChange(value)}
      {...props}
    >
      {typeof children === 'string' ? (
        <Text style={[
          styles.tabsTriggerText,
          isActive && styles.tabsTriggerTextActive
        ]}>
          {children}
        </Text>
      ) : (
        children
      )}
    </TouchableOpacity>
  );
}

function TabsContent({ value, children, style, ...props }: TabsContentProps) {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error('TabsContent must be used within Tabs');
  }

  const { value: currentValue } = context;

  if (currentValue !== value) {
    return null;
  }

  return (
    <View style={[styles.tabsContent, style]} {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    gap: 8,
    width: '100%',
  },
  tabsList: {
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  tabsTrigger: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9,
    flexDirection: 'row',
    gap: 6,
    minHeight: 40,
  },
  tabsTriggerActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  tabsTriggerText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6b7280',
  },
  tabsTriggerTextActive: {
    color: '#111827',
  },
  tabsContent: {
    flex: 1,
    width: '100%',
  },
});

export { Tabs, TabsContent, TabsList, TabsTrigger };

