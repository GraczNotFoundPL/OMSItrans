# OMSItrans — Specyfikacja bezpieczeństwa Firestore

## 1. Niezmienniki danych (Data Invariants)

1. **Izolacja PII**: Publiczna kolekcja `/users/{userId}` nie zawiera adresu e-mail ani innych danych wrażliwych. Powiadomienia `/users/{userId}/notifications/{notificationId}` mogą być odczytywane, aktualizowane i usuwane wyłącznie przez właściciela (`request.auth.uid == userId`).
2. **Integralność tożsamości**: `authorId`, `userId`, `actorId` oraz `uid` muszą zawsze odpowiadać `request.auth.uid` i pozostają niezmienne po utworzeniu.
3. **Weryfikacja adresu e-mail**: Wszystkie operacje zapisu wymagają `request.auth.token.email_verified == true`.
4. **Ochrona pól systemowych i niezmiennych**: Pole `role` w profilu użytkownika może przyjąć wyłącznie `'user'` (brak możliwości samo-nadania uprawnień). Pola `createdAt`, `authorId`, `id` są niezmienne.
5. **Atomowość ocen i komentarzy**: Zmiana `ratingSum`/`ratingCount` w `/photos/{photoId}` przez innego użytkownika wymaga jednoczesnego istnienia jego oceny w `/photos/{photoId}/ratings/{uid}` (`existsAfter`). Zmiana `commentsCount` dozwolona jest wyłącznie o ±1.
6. **Ochrona identyfikatorów i rozmiarów**: Każde ID w ścieżce i dokumencie musi spełniać `^[a-zA-Z0-9_\-]+$` (max 128 znaków). Każdy ciąg znaków i lista `tags` mają jawny limit długości (max 8 tagów).
7. **Zapobieganie spamowi w powiadomieniach**: Powiadomienie może zostać utworzone wyłącznie dla rzeczywistego właściciela istniejącego zdjęcia (`get(/photos/{photoId}).data.authorId == userId`), przez innego użytkownika (`request.auth.uid != userId`) i zawsze ze statusem `read == false`.

## 2. "Dirty Dozen" — scenariusze odrzuconych ładunków (PERMISSION_DENIED)

1. **Podszywanie się pod autora zdjęcia**: `create /photos/p1` z `authorId: "inna_osoba"`.
2. **Pole widmo (Shadow Field)**: `create /photos/p1` z dodatkowym polem `isFeatured: true`.
3. **Eskalacja roli**: `create /users/uid1` lub `update /users/uid1` z `role: "admin"`.
4. **Odczyt cudzych powiadomień**: `get` lub `list` `/users/inna_osoba/notifications` jako inny zalogowany użytkownik.
5. **Fałszywe powiadomienie bez zdjęcia**: `create /users/uid2/notifications/n1` dla nieistniejącego `photoId` lub gdy zdjęcie nie należy do `uid2`.
6. **Manipulacja średnią ocen**: `update /photos/p1` zmieniający `ratingSum` o `+999`.
7. **Ocena spoza skali**: `create /photos/p1/ratings/uid1` z `value: 6` lub `value: 0`.
8. **Zatrucie ID**: `create /photos/../../złe_id` lub ID dłuższe niż 128 znaków.
9. **Przekroczenie limitu listy tagów**: `create /photos/p1` z 20 elementami w `tags`.
10. **Zmiana czasu utworzenia**: `create /photos/p1` z `createdAt` różnym od `request.time`.
11. **Usuwanie cudzego komentarza**: `delete /photos/p1/comments/c1` jako użytkownik niebędący autorem komentarza ani zdjęcia.
12. **Niezautoryzowany zapis bez weryfikacji e-maila**: dowolny `create`/`update`/`delete` przy `email_verified == false`.
