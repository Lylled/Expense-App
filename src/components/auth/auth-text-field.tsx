import { TextInput, type TextInputProps } from 'react-native';

import { TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function AuthTextField(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textTertiary}
      // A placeholder disappears once the field has text, and screen
      // readers don't reliably read it as the field's name.
      accessibilityLabel={props.placeholder}
      {...props}
      style={[TextFieldStyle, inputColors(theme), props.style]}
    />
  );
}
