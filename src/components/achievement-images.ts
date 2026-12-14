import type { ImageSourcePropType } from 'react-native';
import type { AchievementId } from './achievements';

/**
 * Badge image registry. Missing images deliberately fall back to Ionicons.
 *
 * 1) Put the image at assets/images/badges/<filename>.png
 * 2) Add a static require entry below, for example:
 *    first_book: require('../../assets/images/badges/first-book.png'),
 * 3) Reload Expo. Metro requires static literal paths (no dynamic require()).
 *
 * You do NOT need images now, and no import points to a missing file.
 */
export const achievementImages: Partial<Record<AchievementId, ImageSourcePropType>> = {
  // first_book: require('../../assets/images/badges/first-book.png'),
  // five_books: require('../../assets/images/badges/five-books.png'),
  // ten_books: require('../../assets/images/badges/ten-books.png'),
  // first_finish: require('../../assets/images/badges/first-finish.png'),
  // three_finishes: require('../../assets/images/badges/three-finishes.png'),
  // first_record: require('../../assets/images/badges/first-record.png'),
  // five_records: require('../../assets/images/badges/five-records.png'),
  // ten_records: require('../../assets/images/badges/ten-records.png'),
  // first_analysis: require('../../assets/images/badges/first-analysis.png'),
};
