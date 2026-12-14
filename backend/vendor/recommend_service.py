"""Compatibility entrypoint for the supplied recommendation module.

The integrated output is {items: [{isbn, reason, source, score}], mode}.
The main adapter lives in backend/recommendation.py.
"""
from recommendation import recommend

def recommend_books(user_id, age_group, preferred_genres, preference_profile=None, read_books=None):
    batch = []
    if preference_profile:
        batch = [{"preferred_topics": preference_profile.get("preferred_topics", []),
                  "preferred_aspects": preference_profile.get("preferred_elements", []),
                  "disliked_aspects": preference_profile.get("disliked_elements", [])}]
    return recommend({"user_id":str(user_id), "age_group":age_group,
                      "preferred_genres":preferred_genres, "batches":batch,
                      "read_books":read_books or []})
