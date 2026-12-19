import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { emitWidgetAction, WidgetAction } from '../utils/widgetLink';

function actionFor(widget: string, kind: string): WidgetAction | null {
  if (widget === 'create') return kind === 'todo' ? 'todo' : 'habit';
  if (widget === 'list' || widget === 'flow') return widget;
  return null;
}

/** Home-screen widget links such as forge://create?kind=habit. */
export default function WidgetRoute() {
  const params = useLocalSearchParams<{ widget?: string | string[]; kind?: string | string[] }>();
  const widget = Array.isArray(params.widget) ? params.widget[0] : params.widget || '';
  const kind = Array.isArray(params.kind) ? params.kind[0] : params.kind || '';
  const action = actionFor(widget, kind);

  useEffect(() => {
    if (action) emitWidgetAction(action);
  }, [action]);

  return <Redirect href="/" />;
}
