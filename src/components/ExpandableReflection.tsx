
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type Props = {
  text: string;
};

const MAX_LENGTH = 180;

export default function ExpandableReflection({ text }: Props) {
  const [expanded, setExpanded] = useState(false);

  const MAX_LENGTH = 80;

const isLong =
  text.length > MAX_LENGTH ||
  text.split('\n').length > 4;

  return (
    <View style={styles.container}>
      <Text
        style={styles.content}
        numberOfLines={isLong && !expanded ? 4 : undefined}
        ellipsizeMode="tail"
      >
        {text}
      </Text>

      {isLong && (
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={styles.moreButton}
        >
          <Text style={styles.moreText}>
            {expanded ? '접기' : '더보기'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },

  content: {
    fontSize: 14,
    lineHeight: 23,
    color: '#493326',
  },

  moreButton: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },

  moreText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#59634F',
  },
});
