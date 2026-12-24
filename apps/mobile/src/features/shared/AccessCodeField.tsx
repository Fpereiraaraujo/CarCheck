import { copy } from '@/copy/pt-BR';
import { Button, TextField } from '@/design-system/components';
import { forgetAccessCode, useSavedAccessCode } from '@/intelligence/accessCode';

const a = copy.ai.intelligence;

/** Pede o código só até o servidor aceitar; depois mostra apenas como trocar. */
export function AccessCodeField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const saved = useSavedAccessCode();
  if (saved)
    return (
      <Button
        label={a.changeCode}
        variant="ghost"
        onPress={() => {
          onChange('');
          forgetAccessCode();
        }}
        testID="access-code-change"
      />
    );
  return (
    <TextField
      label={a.accessCode}
      hint={a.accessHint}
      secureTextEntry
      value={value}
      onChangeText={onChange}
      autoCapitalize="none"
      autoCorrect={false}
      testID="access-code"
    />
  );
}
