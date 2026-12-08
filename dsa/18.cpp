// 18. Valid Anagram
#include <iostream>
#include <string>
using namespace std;

bool isAnagram(const string& s, const string& t) {
    if (s.size() != t.size()) return false;
    int freq[26] = {0};
    for (int i = 0; i < (int)s.size(); i++) {
        freq[s[i] - 'a']++;
        freq[t[i] - 'a']--;
    }
    for (int c : freq) {
        if (c != 0) return false;
    }
    return true;
}

int main() {
    cout << (isAnagram("anagram", "nagaram") ? "Anagram" : "Not Anagram") << "\n";
    return 0;
}
