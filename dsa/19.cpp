// 19. First Non-Repeating Character
#include <iostream>
#include <string>
using namespace std;

int firstUniqueChar(const string& s) {
    int freq[256] = {0};
    for (unsigned char c : s) freq[c]++;
    for (int i = 0; i < (int)s.size(); i++) {
        if (freq[(unsigned char)s[i]] == 1) return i;
    }
    return -1;
}

int main() {
    string s = "leetcode";
    int idx = firstUniqueChar(s);
    if (idx != -1) cout << "First unique: " << s[idx] << " at index " << idx << "\n";
    else cout << "None\n";
    return 0;
}
