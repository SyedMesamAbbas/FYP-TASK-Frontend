import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Image,
  ScrollView,
  Alert,
  Modal,
  StatusBar,
  ActivityIndicator,
  FlatList,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import colors from '../utils/colors';
import { BASE_URL, apiFetch } from '../../config/api';

const PRIMARY = colors?.primary || '#1E8E7E';
const FALLBACK_AVATAR = require('../../../assets/images/avatar.png');

const PLAN_DETAILS = {
  normal: { planType: 'Normal', weeks: 16, classesPerWeek: 1 },
  fast8: { planType: 'Accelerated', weeks: 8, classesPerWeek: 2 },
  fast4: { planType: 'Accelerated', weeks: 4, classesPerWeek: 4 },
};

const readJson = async response => {
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
};

const getProfilePictureUri = tutor => {
  const value = String(tutor?.profile_picture_url || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  const serverRoot = BASE_URL.replace(/\/api\/?$/i, '');
  return `${serverRoot}/${value.replace(/^\/+/, '')}`;
};

const TutorAvatar = ({ tutor, size = 60 }) => {
  const uri = getProfilePictureUri(tutor);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  return (
    <Image
      source={uri && !failed ? { uri } : FALLBACK_AVATAR}
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
      onError={() => setFailed(true)}
      accessibilityLabel={`${tutor?.tutor_name || 'Tutor'} profile picture`}
    />
  );
};

const ProfileRow = ({ icon, label, value }) => (
  <View style={styles.profileRow}>
    <Icon name={icon} size={18} color={PRIMARY} />
    <View style={styles.profileRowText}>
      <Text style={styles.profileRowLabel}>{label}</Text>
      <Text style={styles.profileRowValue}>
        {value !== null && value !== undefined && String(value).trim() !== ''
          ? String(value)
          : 'Not provided'}
      </Text>
    </View>
  </View>
);

const TopTutorsScreen = ({ navigation, route }) => {
  const params = route?.params || {};
  const courseId = Number(params.courseId);
  const courseName = params.courseName || 'Selected course';
  const planKey = String(params.planKey || '').toLowerCase();

  const [tutors, setTutors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [responseMeta, setResponseMeta] = useState({});
  const [profileTutor, setProfileTutor] = useState(null);
  const [selectingId, setSelectingId] = useState(null);
  const [enrolled, setEnrolled] = useState(
    params.isEnrolled === true || params.isEnrolled === 'true',
  );

  const fetchTutors = useCallback(async () => {
    if (!Number.isInteger(courseId) || courseId <= 0) {
      setError('Course information is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        setError('Your login session has expired. Please login again.');
        setTutors([]);
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Student/top-tutors?courseId=${encodeURIComponent(
          courseId,
        )}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        },
      );
      const data = await readJson(response);

      if (!response.ok) {
        setTutors([]);
        setError(data?.message || 'Unable to load tutor recommendations.');
        return;
      }

      setTutors(Array.isArray(data?.tutors) ? data.tutors : []);
      setResponseMeta(data || {});
      if (typeof data?.is_enrolled === 'boolean') {
        setEnrolled(data.is_enrolled);
      }
    } catch (fetchError) {
      console.log('TOP TUTORS ERROR:', fetchError);
      setTutors([]);
      setError('Unable to connect to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    fetchTutors();
  }, [fetchTutors]);

  const getPlanDetails = () => {
    const selectedPlan = PLAN_DETAILS[planKey] || {};

    return {
      planKey,
      planType: params.planType || selectedPlan.planType || 'Normal',
      planWeeks: Number(params.planWeeks ?? selectedPlan.weeks ?? 0),
      planClassesPerWeek: Number(
        params.planClassesPerWeek ?? selectedPlan.classesPerWeek ?? 0,
      ),
    };
  };

  const isNonVisiting = tutor => {
    const mode = String(tutor?.teaching_mode || '')
      .toLowerCase()
      .replace(/[\s_-]/g, '');
    return mode === 'nonvisiting';
  };

  const navigateToTutorSelection = (tutor, navigationParams) => {
    const destination = isNonVisiting(tutor)
      ? 'StudentFindTutorNonVisting'
      : 'StudentFindTutor';

    setProfileTutor(null);
    navigation.navigate(destination, {
      courseId,
      courseName,
      recommendedTutorId: Number(tutor.tutor_id),
      recommendedTutorName: tutor.tutor_name,
      ...navigationParams,
    });
  };

  const selectTutor = async tutor => {
    if (!tutor?.tutor_id || selectingId !== null) return;

    const nonVisiting = isNonVisiting(tutor);
    let userLat = params.userLat;
    let userLng = params.userLng;

    // Visiting tutor search uses the same location values as the existing
    // StudentCourses screen. Non-visiting search does not require location.
    if (!nonVisiting) {
      if (userLat == null || userLng == null) {
        try {
          const [storedLat, storedLng] = await Promise.all([
            AsyncStorage.getItem('latitude'),
            AsyncStorage.getItem('longitude'),
          ]);
          userLat = storedLat;
          userLng = storedLng;
        } catch {
          // The validation below shows one consistent message to the student.
        }
      }

      if (userLat == null || userLng == null) {
        Alert.alert(
          'Location Required',
          'Enable location access before selecting a visiting tutor.',
        );
        return;
      }
    }

    const alreadyEnrolled = enrolled || responseMeta?.is_enrolled === true;
    const selectedPlan = PLAN_DETAILS[planKey];

    if (!alreadyEnrolled && !selectedPlan) {
      Alert.alert(
        'Choose a Course Plan',
        'Go back, choose a course plan, and then open Top 5 Tutors again.',
      );
      return;
    }

    setSelectingId(Number(tutor.tutor_id));

    try {
      let enrolledDuringSelection = false;

      if (!alreadyEnrolled) {
        const token = await AsyncStorage.getItem('token');
        if (!token) {
          Alert.alert(
            'Authentication Error',
            'Your login session has expired. Please login again.',
          );
          return;
        }

        // Reuse the existing enrollment endpoint; do not add tutor_id to
        // Student_Course or create a parallel enrollment table.
        const response = await apiFetch(`${BASE_URL}/Student/add-courses`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            courseIds: [courseId],
            planKey,
          }),
        });
        const data = await readJson(response);

        // A concurrent enrollment has the same desired end state. All other
        // errors are shown and the student remains on this screen.
        if (!response.ok && response.status !== 409) {
          Alert.alert(
            'Enrollment Failed',
            data?.message || 'Unable to enroll in this course.',
          );
          return;
        }

        enrolledDuringSelection = response.ok;
        setEnrolled(true);
      }

      const plan = getPlanDetails();
      const navigationParams = {
        planType: plan.planType,
        planWeeks: plan.planWeeks,
        planClassesPerWeek: plan.planClassesPerWeek,
        userLat,
        userLng,
      };

      const openTutorScheduler = () =>
        navigateToTutorSelection(tutor, navigationParams);

      if (enrolledDuringSelection) {
        Alert.alert(
          'Course Enrolled',
          `Choose an available schedule for ${
            tutor.tutor_name || 'this tutor'
          } to continue the existing enrollment request.`,
          [{ text: 'Continue', onPress: openTutorScheduler }],
        );
      } else {
        openTutorScheduler();
      }
    } catch (selectionError) {
      console.log('SELECT TUTOR ERROR:', selectionError);
      Alert.alert(
        'Unable to Continue',
        selectionError?.message || 'Please try again.',
      );
    } finally {
      setSelectingId(null);
    }
  };

  const renderTutor = ({ item, index }) => {
    const rating = Number(item?.average_rating) || 0;
    const feedbackCount = Number(
      item?.total_feedback ?? item?.total_reviews ?? 0,
    );
    const alreadyEnrolled = enrolled || responseMeta?.is_enrolled === true;
    const isSelecting = selectingId === Number(item.tutor_id);

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.rankBadge}>
            <Text style={styles.rankText}>#{item.rank || index + 1}</Text>
          </View>

          <TutorAvatar tutor={item} size={58} />

          <View style={styles.cardIdentity}>
            <Text style={styles.tutorName} numberOfLines={2}>
              {item.tutor_name || 'Tutor'}
            </Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {item.teaching_mode || 'Teaching mode unavailable'}
            </Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {item.institute || 'Institute unavailable'}
            </Text>
          </View>
        </View>

        <View style={styles.ratingRow}>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map(star => (
              <Icon
                key={star}
                name={star <= Math.round(rating) ? 'star' : 'star-border'}
                size={17}
                color={star <= Math.round(rating) ? '#F59E0B' : '#CBD5E1'}
              />
            ))}
          </View>
          <Text style={styles.ratingValue}>
            {feedbackCount > 0 ? rating.toFixed(1) : '—'}
          </Text>
          <Text style={styles.feedbackCount}>
            {feedbackCount > 0
              ? `${feedbackCount} feedback entr${
                  feedbackCount === 1 ? 'y' : 'ies'
                }`
              : 'No feedback yet'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Icon name="workspace-premium" size={17} color="#64748B" />
          <Text style={styles.detailText} numberOfLines={2}>
            {item.qualification || 'Qualification not provided'}
            {item.experience != null
              ? ` · ${item.experience} year(s) experience`
              : ''}
          </Text>
        </View>

        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => setProfileTutor(item)}
            activeOpacity={0.8}
          >
            <Icon name="person-outline" size={17} color={PRIMARY} />
            <Text style={styles.profileButtonText}>View profile</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.selectButton,
              selectingId !== null && styles.disabledButton,
            ]}
            disabled={selectingId !== null}
            onPress={() => selectTutor(item)}
            activeOpacity={0.8}
          >
            {isSelecting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Icon name="how-to-reg" size={17} color="#FFFFFF" />
                <Text style={styles.selectButtonText}>
                  {alreadyEnrolled ? 'Select tutor' : 'Enroll & select'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderProfileModal = () => {
    if (!profileTutor) return null;

    const rating = Number(profileTutor.average_rating) || 0;
    const feedbackCount = Number(
      profileTutor.total_feedback ?? profileTutor.total_reviews ?? 0,
    );
    const previousTeachers = Array.isArray(profileTutor.previous_teachers)
      ? profileTutor.previous_teachers
      : [];
    const languages = Array.isArray(profileTutor.programming_languages)
      ? profileTutor.programming_languages
      : [];
    const alreadyEnrolled = enrolled || responseMeta?.is_enrolled === true;

    return (
      <Modal
        visible={!!profileTutor}
        transparent
        animationType="slide"
        onRequestClose={() => setProfileTutor(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.profileModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tutor Profile</Text>
              <TouchableOpacity
                onPress={() => setProfileTutor(null)}
                accessibilityLabel="Close tutor profile"
              >
                <Icon name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.profileScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.profileHero}>
                <TutorAvatar tutor={profileTutor} size={88} />
                <Text style={styles.profileName}>
                  {profileTutor.tutor_name || 'Tutor'}
                </Text>
                <Text style={styles.profileRank}>
                  Rank #{profileTutor.rank || '—'} ·{' '}
                  {profileTutor.teaching_mode || 'Tutor'}
                </Text>
                <View style={styles.profileRatingRow}>
                  <Icon name="star" size={19} color="#F59E0B" />
                  <Text style={styles.profileRating}>
                    {feedbackCount > 0 ? rating.toFixed(1) : 'No ratings'}
                  </Text>
                  <Text style={styles.profileFeedbackCount}>
                    {feedbackCount > 0
                      ? `· ${feedbackCount} feedback entr${
                          feedbackCount === 1 ? 'y' : 'ies'
                        }`
                      : ''}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setProfileTutor(null);
                  navigation.navigate('TutorReviews', {
                    tutorId: profileTutor.tutor_id,
                  });
                }}
              >
                <Text style={styles.reviewsLink}>Read reviews and replies</Text>
              </TouchableOpacity>


              <Text style={styles.sectionTitle}>Course & Qualifications</Text>
              <View style={styles.profileSection}>
                <ProfileRow
                  icon="school"
                  label="Institute"
                  value={profileTutor.institute}
                />
                <ProfileRow
                  icon="workspace-premium"
                  label="Qualification"
                  value={profileTutor.qualification}
                />
                <ProfileRow
                  icon="work"
                  label="Experience"
                  value={
                    profileTutor.experience != null
                      ? `${profileTutor.experience} year(s)`
                      : null
                  }
                />
                <ProfileRow
                  icon="menu-book"
                  label="Course grade"
                  value={profileTutor.grade}
                />
                <ProfileRow
                  icon="place"
                  label="Location"
                  value={profileTutor.location}
                />
                <ProfileRow
                  icon="science"
                  label="Lab"
                  value={
                    profileTutor.lab_completed == null
                      ? null
                      : profileTutor.lab_completed
                      ? 'Completed'
                      : 'Not completed'
                  }
                />
              </View>

              <Text style={styles.sectionTitle}>Previous Teachers</Text>
              <View style={styles.profileSection}>
                {previousTeachers.length > 0 ? (
                  previousTeachers.map((teacher, index) => (
                    <View
                      key={`${teacher.previous_teacher_id || index}-${index}`}
                      style={styles.previousTeacher}
                    >
                      <Text style={styles.previousTeacherName}>
                        {teacher.teacher_name || 'Teacher'}
                      </Text>
                      <Text style={styles.previousTeacherMeta}>
                        {[teacher.institute, teacher.study_year]
                          .filter(Boolean)
                          .join(' · ') || 'Institute/year not provided'}
                      </Text>
                      {!!teacher.description && (
                        <Text style={styles.previousTeacherDescription}>
                          {teacher.description}
                        </Text>
                      )}
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyProfileText}>
                    No previous teacher information provided.
                  </Text>
                )}
              </View>

              {languages.length > 0 && (
                <>
                  <Text style={styles.sectionTitle}>Programming Languages</Text>
                  <View style={styles.languageWrap}>
                    {languages.map((language, index) => (
                      <View
                        key={`${language.language_id || index}-${index}`}
                        style={styles.languageChip}
                      >
                        <Text style={styles.languageChipText}>
                          {language.language_name || 'Language'}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.profileSelectButton,
                selectingId !== null && styles.disabledButton,
              ]}
              disabled={selectingId !== null}
              onPress={() => selectTutor(profileTutor)}
            >
              {selectingId !== null ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="how-to-reg" size={19} color="#FFFFFF" />
                  <Text style={styles.profileSelectButtonText}>
                    {alreadyEnrolled
                      ? 'Select this tutor'
                      : 'Enroll & select this tutor'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
        >
          <Icon name="arrow-back" size={23} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Top 5 Tutors</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {courseName}
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.introBanner}>
        <Icon name="star" size={20} color="#F59E0B" />
        <View style={styles.introText}>
          <Text style={styles.introTitle}>Ranked by student feedback</Text>
          <Text style={styles.introSubtitle}>
            Only eligible tutors teaching this course are shown. Tutors without
            feedback appear after rated tutors.
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={PRIMARY} />
          <Text style={styles.stateText}>Finding the top tutors...</Text>
        </View>
      ) : (
        <FlatList
          data={tutors}
          keyExtractor={item => String(item.tutor_id)}
          renderItem={renderTutor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <Text style={styles.resultCount}>
              {tutors.length} tutor{tutors.length === 1 ? '' : 's'} shown
              {tutors.length < 5 ? ' · fewer than five available' : ''}
            </Text>
          }
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Icon
                name={error ? 'error-outline' : 'person-search'}
                size={46}
                color="#94A3B8"
              />
              <Text style={styles.emptyTitle}>
                {error ? 'Unable to Load Tutors' : 'No Eligible Tutors'}
              </Text>
              <Text style={styles.stateText}>
                {error ||
                  'No eligible tutors are currently teaching this course.'}
              </Text>
              {!!error && (
                <TouchableOpacity
                  style={styles.retryButton}
                  onPress={fetchTutors}
                >
                  <Icon name="refresh" size={18} color="#FFFFFF" />
                  <Text style={styles.retryButtonText}>Try again</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      {renderProfileModal()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  reviewsLink: {
    color: '#168779',
    fontWeight: '700',
    textAlign: 'center',
    marginVertical: 10,
  },
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  headerTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
  headerSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  headerSpacer: { width: 40 },
  introBanner: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  introText: { flex: 1, marginLeft: 9 },
  introTitle: { fontSize: 14, fontWeight: '700', color: '#92400E' },
  introSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: '#A16207',
    marginTop: 3,
  },
  listContent: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  resultCount: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 12,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  rankBadge: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 5,
    borderRadius: 15,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  rankText: { color: PRIMARY, fontWeight: '800', fontSize: 12 },
  avatar: { backgroundColor: '#E2E8F0' },
  cardIdentity: { flex: 1, marginLeft: 11 },
  tutorName: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  cardMeta: { fontSize: 12, color: '#64748B', marginTop: 3 },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 13,
    marginBottom: 10,
  },
  starsRow: { flexDirection: 'row', marginRight: 7 },
  ratingValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginRight: 7,
  },
  feedbackCount: { fontSize: 12, color: '#64748B' },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start' },
  detailText: {
    flex: 1,
    marginLeft: 7,
    fontSize: 13,
    lineHeight: 18,
    color: '#475569',
  },
  cardActions: { flexDirection: 'row', marginTop: 15 },
  profileButton: {
    flex: 1,
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: PRIMARY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  profileButtonText: {
    color: PRIMARY,
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 5,
  },
  selectButton: {
    flex: 1.25,
    height: 42,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 5,
  },
  disabledButton: { opacity: 0.55 },
  centerState: {
    flex: 1,
    minHeight: 250,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  stateText: {
    color: '#64748B',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 12,
  },
  emptyTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 14,
  },
  retryButton: {
    marginTop: 18,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: { color: '#FFFFFF', fontWeight: '700', marginLeft: 6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  profileModalCard: {
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingBottom: 14,
  },
  modalHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
  profileScrollContent: { padding: 18 },
  profileHero: { alignItems: 'center', marginBottom: 18 },
  profileName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 10,
    textAlign: 'center',
  },
  profileRank: { fontSize: 13, color: '#64748B', marginTop: 4 },
  profileRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 9,
  },
  profileRating: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginLeft: 5,
  },
  profileFeedbackCount: { fontSize: 13, color: '#64748B', marginLeft: 5 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
    marginBottom: 8,
  },
  profileSection: {
    backgroundColor: '#F8FAFC',
    borderRadius: 11,
    padding: 12,
    marginBottom: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 11,
  },
  profileRowText: { flex: 1, marginLeft: 9 },
  profileRowLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  profileRowValue: {
    fontSize: 14,
    color: '#1E293B',
    marginTop: 2,
    lineHeight: 19,
  },
  previousTeacher: { marginBottom: 12 },
  previousTeacherName: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
  previousTeacherMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  previousTeacherDescription: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
    marginTop: 4,
  },
  emptyProfileText: { fontSize: 13, color: '#64748B' },
  languageWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  languageChip: {
    backgroundColor: '#ECFDF5',
    borderRadius: 15,
    paddingHorizontal: 11,
    paddingVertical: 6,
    marginRight: 7,
    marginBottom: 7,
  },
  languageChipText: { color: PRIMARY, fontSize: 12, fontWeight: '700' },
  profileSelectButton: {
    height: 48,
    marginHorizontal: 18,
    borderRadius: 10,
    backgroundColor: PRIMARY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSelectButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 7,
  },
});

export default TopTutorsScreen;
