// 16. Reverse String
#include <iostream>
#include <string>
using namespace std;

void reverseString(string& s) {
    int l = 0, r = (int)s.size() - 1;
    while (l < r) {
        swap(s[l], s[r]);
        l++;
        r--;
    }
}

int main() {
    string s = "hello";
    reverseString(s);
    cout << s << "\n";
    return 0;
}
